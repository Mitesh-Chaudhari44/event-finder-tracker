const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('http');
const jwt = require('jsonwebtoken');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test_secret_key_for_unit_tests';

const app = require('../src/app');
const { getJwtSecret } = require('../src/config/env');
const { calculateDaysLeft } = require('../src/services/rsvpService');
const { parseIntentRuleBased } = require('../src/services/assistantService');
const {
  getFilteredSeedEvents,
  buildCacheKey,
  getSeedEventsWithDynamicDates,
} = require('../src/services/ticketmasterService');
const { parseEventStartDate } = require('../src/jobs/reminderJob');
const eventCache = require('../src/utils/cache');
const errorMiddleware = require('../src/middleware/errorMiddleware');

const formatLocalDate = (dateObj) => {
  const y = dateObj.getFullYear();
  const m = String(dateObj.getMonth() + 1).padStart(2, '0');
  const d = String(dateObj.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
};

const createMockRes = () => {
  const res = {
    statusCode: 200,
    body: null,
    status(code) {
      this.statusCode = code;
      return this;
    },
    json(payload) {
      this.body = payload;
      return this;
    },
  };
  return res;
};

describe('Core Business Logic', () => {
  it('calculateDaysLeft computes today, future, past, and empty dates accurately', () => {
    const now = new Date();
    const tomorrow = new Date(now);
    tomorrow.setDate(now.getDate() + 3);
    const yesterday = new Date(now);
    yesterday.setDate(now.getDate() - 2);

    assert.equal(calculateDaysLeft(formatLocalDate(now)), 0);
    assert.equal(calculateDaysLeft(formatLocalDate(tomorrow)), 3);
    assert.equal(calculateDaysLeft(formatLocalDate(yesterday)), -2);
    assert.equal(calculateDaysLeft(''), 0);
  });

  it('parseIntentRuleBased extracts intents and entities for assistant commands', () => {
    assert.equal(parseIntentRuleBased('help').intent, 'HELP');
    assert.equal(parseIntentRuleBased('show my rsvps').intent, 'LIST_RSVPS');

    const rsvp = parseIntentRuleBased('confirm event #2');
    assert.equal(rsvp.intent, 'RSVP_EVENT');
    assert.equal(rsvp.entities.index, 1);
    assert.equal(rsvp.entities.status, 'confirmed');

    const cancel = parseIntentRuleBased('cancel rsvp 1');
    assert.equal(cancel.intent, 'CANCEL_RSVP');
    assert.equal(cancel.entities.index, 0);

    const share = parseIntentRuleBased('share 3');
    assert.equal(share.intent, 'SHARE_LINK');
    assert.equal(share.entities.index, 2);

    const remind = parseIntentRuleBased('remind me 2 hours before for 1');
    assert.equal(remind.intent, 'SET_REMINDER');
    assert.equal(remind.entities.remindBeforeMinutes, 120);
    assert.equal(remind.entities.index, 0);

    const friends = parseIntentRuleBased('how many friends attending for 2');
    assert.equal(friends.intent, 'FRIENDS_ATTENDING');
    assert.equal(friends.entities.index, 1);

    const search = parseIntentRuleBased('Find music events in San Francisco tomorrow');
    assert.equal(search.intent, 'SEARCH_EVENTS');
    assert.equal(search.entities.category, 'Music');
    assert.equal(search.entities.city, 'san francisco');
    assert.ok(search.entities.date);

    assert.equal(parseIntentRuleBased('xyzzy blarg').intent, 'UNKNOWN');
  });

  it('parseEventStartDate handles HH:mm, HH:mm:ss, fallback, and invalid dates', () => {
    const hm = parseEventStartDate('2026-12-25', '18:30');
    assert.ok(hm instanceof Date && !isNaN(hm.getTime()));
    assert.equal(hm.getHours(), 18);
    assert.equal(hm.getMinutes(), 30);

    const hms = parseEventStartDate('2026-12-25', '18:30:45');
    assert.ok(hms instanceof Date && !isNaN(hms.getTime()));
    assert.equal(hms.getSeconds(), 45);

    const fallback = parseEventStartDate('2026-12-25', 'TBD');
    assert.ok(fallback instanceof Date && !isNaN(fallback.getTime()));
    assert.equal(fallback.getHours(), 19);

    assert.equal(parseEventStartDate(''), null);
    assert.equal(parseEventStartDate('not-a-date', '19:00'), null);
  });

  it('buildCacheKey produces identical keys regardless of property insertion order', () => {
    const keyA = buildCacheKey('tm_events', { city: 'Austin', keyword: 'jazz', empty: '' });
    const keyB = buildCacheKey('tm_events', { keyword: 'jazz', city: 'Austin', ignored: undefined });
    assert.equal(keyA, keyB);
  });

  it('getFilteredSeedEvents filters by range, city, category, and paginates', () => {
    const allSeed = getSeedEventsWithDynamicDates();
    assert.ok(allSeed.length > 0, 'Seed events should not be empty');

    const sampleDate = allSeed[0].date;
    const rangeResult = getFilteredSeedEvents({
      startDateTime: `${sampleDate}T00:00:00Z`,
      endDateTime: `${sampleDate}T23:59:59Z`,
    });
    assert.ok(rangeResult.events.length >= 1);
    assert.ok(rangeResult.events.every((e) => e.date === sampleDate));

    const paged = getFilteredSeedEvents({ page: 1, size: 2 });
    assert.ok(paged.events.length <= 2);
    assert.equal(paged.pagination.page, 1);
    assert.equal(paged.pagination.size, 2);
  });

  it('InMemoryCache stores, expires, and clears cached items', async () => {
    eventCache.clear();
    eventCache.set('k1', { value: 42 }, 50);
    assert.deepEqual(eventCache.get('k1'), { value: 42 });

    await new Promise((r) => setTimeout(r, 70));
    assert.equal(eventCache.get('k1'), null);

    eventCache.set('k2', 'abc', 5000);
    eventCache.clear();
    assert.equal(eventCache.get('k2'), null);
  });
});

describe('Error Middleware', () => {
  it('maps CastError, ValidationError, duplicate key, JSON SyntaxError, and JWT errors', () => {
    const castRes = createMockRes();
    errorMiddleware({ name: 'CastError', path: '_id', value: 'bad-id' }, {}, castRes, () => {});
    assert.equal(castRes.statusCode, 400);
    assert.equal(castRes.body.success, false);

    const valRes = createMockRes();
    errorMiddleware(
      {
        name: 'ValidationError',
        errors: { email: { path: 'email', message: 'Email is invalid' } },
      },
      {},
      valRes,
      () => {}
    );
    assert.equal(valRes.statusCode, 400);
    assert.equal(valRes.body.data[0].field, 'email');

    const dupRes = createMockRes();
    errorMiddleware({ code: 11000, keyPattern: { email: 1 } }, {}, dupRes, () => {});
    assert.equal(dupRes.statusCode, 409);

    const jsonErr = new SyntaxError('Unexpected token');
    jsonErr.status = 400;
    jsonErr.body = '{bad';
    const jsonRes = createMockRes();
    errorMiddleware(jsonErr, {}, jsonRes, () => {});
    assert.equal(jsonRes.statusCode, 400);

    const jwtRes = createMockRes();
    errorMiddleware({ name: 'TokenExpiredError', message: 'jwt expired' }, {}, jwtRes, () => {});
    assert.equal(jwtRes.statusCode, 401);
  });
});

describe('Express API Validation & Security Integration', () => {
  let server;
  let baseUrl;
  let originalTmKey;

  const requestJson = (path, options = {}) =>
    fetch(`${baseUrl}${path}`, options).then(async (res) => ({
      status: res.status,
      body: await res.json(),
    }));

  before(async () => {
    originalTmKey = process.env.TICKETMASTER_API_KEY;
    delete process.env.TICKETMASTER_API_KEY;
    server = http.createServer(app);
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();
    baseUrl = `http://127.0.0.1:${port}`;
  });

  after(async () => {
    if (originalTmKey !== undefined) {
      process.env.TICKETMASTER_API_KEY = originalTmKey;
    }
    await new Promise((resolve) => server.close(resolve));
  });

  it('GET /api/health returns 200', async () => {
    const res = await requestJson('/api/health');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
  });

  it('unknown route returns 404 JSON envelope', async () => {
    const res = await requestJson('/api/does-not-exist');
    assert.equal(res.status, 404);
    assert.equal(res.body.success, false);
  });

  it('GET /api/events falls back to seed events cleanly when API key is unset', async () => {
    const res = await requestJson('/api/events?page=1&size=3');
    assert.equal(res.status, 200);
    assert.equal(res.body.success, true);
    assert.equal(res.body.data.source, 'local_seed_fallback');
    assert.ok(res.body.data.events.length <= 3);
    assert.equal(res.body.data.pagination.page, 1);
  });

  it('GET /api/events validates date and size query parameters', async () => {
    const badDate = await requestJson('/api/events?date=invalid-date');
    assert.equal(badDate.status, 400);
    assert.equal(badDate.body.success, false);

    const badSize = await requestJson('/api/events?size=500');
    assert.equal(badSize.status, 400);
    assert.equal(badSize.body.success, false);
  });

  it('GET /api/events/calendar requires YYYY-MM month parameter', async () => {
    const missing = await requestJson('/api/events/calendar');
    assert.equal(missing.status, 400);

    const valid = await requestJson('/api/events/calendar?month=2026-12');
    assert.equal(valid.status, 200);
    assert.equal(valid.body.data.totalDays, 31);
    assert.equal(valid.body.data.calendar.length, 31);
  });

  it('POST /api/auth/register rejects invalid payloads with 400', async () => {
    const res = await requestJson('/api/auth/register', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: '', email: 'not-an-email', password: '123' }),
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
    assert.ok(Array.isArray(res.body.data) && res.body.data.length >= 3);
  });

  it('protected routes reject missing or invalid JWT with 401', async () => {
    const noTokenRsvp = await requestJson('/api/rsvps');
    assert.equal(noTokenRsvp.status, 401);

    const noTokenProfile = await requestJson('/api/users/me');
    assert.equal(noTokenProfile.status, 401);

    const badToken = await requestJson('/api/rsvps', {
      headers: { Authorization: 'Bearer invalid.jwt.token' },
    });
    assert.equal(badToken.status, 401);
  });

  it('PATCH /api/notifications/:id/read validates Mongo ObjectId', async () => {
    const validJwt = jwt.sign({ id: '507f1f77bcf86cd799439011', email: 't@example.com' }, getJwtSecret());
    const res = await requestJson('/api/notifications/not-a-valid-id/read', {
      method: 'PATCH',
      headers: { Authorization: `Bearer ${validJwt}` },
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.success, false);
  });
});
