# EventPulse: Real-Time Event Finder & Tracker Platform

> A full-stack **MERN** (MongoDB, Express.js, React.js, Node.js) application for discovering live events, managing RSVPs and reminders, tracking unique friend invite referrals, and interacting with a real-time conversational event assistant.

---

## Problem Statement & Solution

People frequently discover interesting concerts, tech meetups, sports games, or festivals across scattered platforms—then forget to RSVP, miss start times, or lose track of which friends are going.

**EventPulse** solves this by providing one unified platform where users can:
1. **Discover** upcoming events via the Ticketmaster Discovery API (with automatic local seed fallback when offline or unconfigured) and an interactive monthly calendar grid.
2. **Track** attendance by marking events as *Interested* or *Confirmed* in a personal dashboard with server-calculated `daysLeft` countdowns.
3. **Never miss an event** through per-event automated reminders (`node-cron`) delivered in real time over Socket.IO and persisted as notifications.
4. **Coordinate with friends** using unique referral invite links backed by atomic MongoDB click tracking.
5. **Act faster** via a real-time conversational assistant supporting natural-language search, RSVP management, reminders, and share links.

### Core User Workflows
- **Discover & Filter**: Search by keyword, city, category, or click a calendar date → inspect event details.
- **RSVP & Dashboard**: Sign up / log in → save an event as *Interested* or *Confirmed* → manage upcoming vs. past RSVPs on the dashboard.
- **Reminders & Notifications**: Configure default reminder preferences in Settings or per-event lead times (15m, 30m, 60m, 2h, 1d) → receive live toast + bell notifications when due.
- **Invite & Track Friends**: Generate an invite link on any RSVPed event → share with friends → see unique click counts update live via Socket.IO.
- **Assistant Chat**: Open the floating chat widget or `/chat` page → ask `"Find music events in San Francisco"`, `"rsvp 1"`, `"cancel rsvp 1"`, `"share 1"`, or `"show my rsvps"`.

---

## Key Features

- **JWT Authentication & User Profiles**: Registration, login, `bcryptjs` password hashing (`passwordHash`), `toJSON()` stripping of sensitive fields, profile defaults (city, default reminder lead time), and automatic 401 session-expiry handling on the frontend.
- **Unified Event Feed & Custom Calendar Grid**: Ticketmaster Discovery API v2 integration with deterministic 5-minute TTL in-memory caching and automatic local seed fallback (`seedEvents.json` with dynamic dates relative to today). Includes a zero-dependency React calendar widget displaying daily event counts.
- **RSVP & Attendance Tracking**: Compound unique index (`{ user: 1, eventId: 1 }`) prevents duplicate RSVPs at the database level; server-side `daysLeft` computation cleanly separates upcoming and past events.
- **Automated Reminders & Notifications**: Background `node-cron` worker (`* * * * *`) checks due reminders, atomically claims each reminder via `findOneAndUpdate` to prevent duplicates, persists `Notification` records, and pushes live `reminder:due` Socket.IO events.
- **Unique Share-Link Referral Tracking**: Generates 12-character hex invite tokens (`crypto.randomBytes(6).toString('hex')`), sets an HTTP-only `visitorId` cookie (`crypto.randomUUID()`), ignores owner self-clicks, and updates `uniqueClickCount` atomically via `findOneAndUpdate` with live `friends:updated` broadcasts.
- **Dual-Engine Conversational Assistant**: Deterministic rule-based NLP intent parser (regex + keyword/date extraction) with optional Anthropic Claude Messages API support and graceful fallback.
- **Centralized Validation & Error Handling**: `express-validator` middleware on all key routes plus a centralized error handler normalizing Mongoose `CastError` (`400`), `ValidationError` (`400`), duplicate key `11000` (`409`), malformed JSON (`400`), and JWT errors (`401`).

---

## Technologies Used

| Layer | Technologies |
| :--- | :--- |
| **Frontend** | React 18, Vite 5, React Router v6, Tailwind CSS, Axios, socket.io-client, react-hot-toast |
| **Backend** | Node.js, Express.js, Socket.IO, node-cron, express-validator, Helmet, CORS, cookie-parser, dotenv |
| **Database** | MongoDB, Mongoose 8 |
| **Security & Auth** | JSON Web Tokens (`jsonwebtoken`), `bcryptjs` |
| **External APIs** | Ticketmaster Discovery API v2 (optional; seed fallback included), Anthropic Messages API (optional) |
| **Testing** | Node.js built-in test runner (`node --test`) + `assert/strict`, Vite production build |

---

## Application Architecture

```text
+----------------------------------------------------------------------------------+
|                              CLIENT (React 18 / Vite)                            |
|  Event Feed & Calendar   RSVP Dashboard & Reminders   Chat Widget   Bell/Toasts  |
+-------------------+-------------------+-------------------+----------------------+
                    | REST (Axios)      | REST (Axios)      | WebSocket (Socket.IO)
                    v                   v                   v
+----------------------------------------------------------------------------------+
|                           SERVER (Node.js / Express)                             |
|   Routes -> Validation -> Controllers -> Services -> Models                      |
|   +------------------+  +------------------+  +-------------------------------+  |
|   | Express API      |  | Socket.IO Server |  | Reminder Cron Worker          |  |
|   | Auth / Helmet /  |  | Room: user:<id>  |  | (* * * * * atomic claim)      |  |
|   | Error Middleware |  | Chat & Alerts    |  |                               |  |
|   +--------+---------+  +--------+---------+  +---------------+---------------+  |
|            +---------------------+----------------------------+                  |
|                                  v                                               |
|   Services: ticketmasterService (cache + seed fallback), rsvpService,            |
|             shareService, assistantService, notificationService, authService     |
|                                  v                                               |
|   MongoDB Collections: Users, Rsvps, ShareLinks, ChatMessages, Notifications     |
+----------------------------------------------------------------------------------+
```

### Directory Structure

```text
event-finder-tracker/
├── package.json                 # Root scripts (dev, start, build, test)
├── VIVA_NOTES.md                # Technical Q&A aligned with the implementation
├── server/
│   ├── .env.example             # Server environment template
│   ├── package.json
│   ├── tests/
│   │   └── core.test.js         # Automated unit & Express integration tests
│   └── src/
│       ├── server.js            # HTTP server, DB connect, Socket.IO & cron startup
│       ├── app.js               # Express app, Helmet, CORS, routes & error handling
│       ├── config/              # db.js (MongoDB) & env.js (centralized config/guards)
│       ├── controllers/         # Thin HTTP handlers delegating to services
│       ├── data/                # seedEvents.json fallback dataset
│       ├── jobs/                # reminderJob.js (node-cron worker)
│       ├── middleware/          # protect, optionalAuth, validate, errorMiddleware
│       ├── models/              # User, Rsvp, ShareLink, ChatMessage, Notification
│       ├── routes/              # Modular Express route definitions
│       ├── services/            # Business logic, caching, NLP/LLM, atomic updates
│       ├── sockets/             # socketManager.js (JWT handshake & user rooms)
│       └── utils/               # apiResponse, asyncHandler, cache
└── client/
    ├── .env.example             # Client environment template
    ├── package.json
    └── src/
        ├── App.jsx              # Routing & global layout
        ├── api/                 # Axios instance (JWT + 401 handler) & API modules
        ├── components/          # Navbar, EventCard, EventCalendar, ChatWidget, NotificationBell
        ├── context/             # AuthContext & SocketContext
        └── pages/               # Home, EventDetail, Dashboard, Profile, ChatPage, Login, Register
```

---

## Setup & Installation

### Prerequisites
- **Node.js** v18 or higher
- **MongoDB** running locally (`mongodb://localhost:27017`) or a MongoDB Atlas connection string

### 1. Clone & Install Dependencies

```bash
git clone https://github.com/Mitesh-Chaudhari44/event-finder-tracker.git
cd event-finder-tracker

# Install root, server, and client dependencies
npm install
npm install --prefix server
npm install --prefix client
```

### Install Code0 (VS Code AI Development Tool)

Install the [Code0 VS Code Extension](https://marketplace.visualstudio.com/items?itemName=frigga.code0), then open this repository:

```bash
code --install-extension frigga.code0
code --reuse-window .
```

Code0 was used for repository navigation, code-flow understanding, implementation review, debugging, testing, and documentation checks during development.

### 2. Configure Environment Variables

Copy the example templates and provide your own values (never commit real `.env` files or API keys):

**`server/.env`** (from `server/.env.example`):
```env
PORT=5000
MONGO_URI=mongodb://localhost:27017/event_finder_tracker
JWT_SECRET=replace_with_a_strong_random_secret
CLIENT_URL=http://localhost:5173
SERVER_PUBLIC_URL=http://localhost:5000
TICKETMASTER_API_KEY=your_ticketmaster_api_key_here
ANTHROPIC_API_KEY=
```

> **Note:** Leaving `TICKETMASTER_API_KEY` empty or as the placeholder automatically enables the realistic local seed fallback dataset so the app works immediately offline. Leaving `ANTHROPIC_API_KEY` empty uses the built-in rule-based NLP assistant parser.

**`client/.env`** (from `client/.env.example`):
```env
VITE_API_URL=http://localhost:5000/api
VITE_SOCKET_URL=http://localhost:5000
```

---

## Running the Application

Run both backend and frontend concurrently from the repository root:

```bash
npm run dev
```

- **Frontend**: `http://localhost:5173`
- **Backend API**: `http://localhost:5000/api`
- **Health Check**: `http://localhost:5000/api/health`

Individual commands:
- `npm run dev:server` / `npm run start:server`
- `npm run dev:client`
- `npm run build` (production Vite bundle in `client/dist`)
- `npm test` (automated backend test suite)

---

## API Endpoints

| Method | Endpoint | Access | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/api/health` | Public | Health check |
| `POST` | `/api/auth/register` | Public | Register a new user and return JWT |
| `POST` | `/api/auth/login` | Public | Authenticate user and return JWT |
| `GET` | `/api/users/me` | Private | Get authenticated user profile & default reminder settings |
| `PUT` | `/api/users/me` | Private | Update user profile & default reminder settings |
| `GET` | `/api/events` | Public / Optional Auth | Paginated events with `keyword`, `city`, `date`, `category`, `page`, `size` |
| `GET` | `/api/events/calendar` | Public / Optional Auth | Daily event counts for a month (`?month=YYYY-MM`) |
| `GET` | `/api/events/:eventId` | Public / Optional Auth | Event details with RSVP status and `friendsAttending` |
| `POST` | `/api/rsvps` | Private | Create or update an RSVP (`interested` / `confirmed`) |
| `GET` | `/api/rsvps` | Private | List user RSVPs filtered by `status` and `when` (`upcoming` / `past`) with `daysLeft` |
| `PATCH` | `/api/rsvps/:eventId` | Private | Update RSVP status (`interested` / `confirmed`) |
| `PATCH` | `/api/rsvps/:eventId/reminder` | Private | Update per-event reminder toggle and lead time (`15`, `30`, `60`, `120`, `1440`) |
| `DELETE` | `/api/rsvps/:eventId` | Private | Remove RSVP for an event |
| `POST` | `/api/events/:eventId/share` | Private | Generate unique invite link (requires active RSVP) |
| `GET` | `/api/share/:token` | Public | Track unique click atomically & redirect to event page |
| `GET` | `/api/events/:eventId/friends` | Public / Optional Auth | Retrieve unique click count for user's share link |
| `GET` | `/api/notifications` | Private | Fetch user notifications and unread count |
| `PATCH` | `/api/notifications/read-all` | Private | Mark all notifications as read |
| `PATCH` | `/api/notifications/:id/read` | Private | Mark a single notification as read (validates Mongo ObjectId) |
| `GET` | `/api/chat/history` | Private | Fetch recent assistant chat messages |
| `POST` | `/api/dev/trigger-reminders` | Dev Only | Manually trigger reminder job (blocked when `NODE_ENV=production`) |

### Socket.IO Real-Time Events

| Event | Direction | Description |
| :--- | :--- | :--- |
| `connection` | Client → Server | Authenticates via `auth.token` JWT and joins room `user:<id>` |
| `chat:message` | Client → Server | Sends `{ text }` to the assistant |
| `chat:typing` | Server → Client | Emits `{ typing: boolean }` while processing |
| `chat:reply` | Server → Client | Delivers assistant text and optional inline event/suggestion payload |
| `friends:updated` | Server → Client | Broadcasts `{ eventId, count }` on a unique share-link click |
| `reminder:due` | Server → Client | Sends notification payload when an event reminder triggers |

---

## Testing & Verification

### Automated Test Suite
Run the backend unit & HTTP validation/integration test suite (no external MongoDB required):

```bash
npm test
```

Latest verified run covers **15 tests across 3 suites** (`server/tests/core.test.js`):
- **Core Business Logic**: `calculateDaysLeft`, `parseIntentRuleBased`, `parseEventStartDate`, `buildCacheKey`, `getFilteredSeedEvents` (including `startDateTime`/`endDateTime` ranges), `InMemoryCache` TTL expiry.
- **Error Middleware**: Mongoose `CastError` (400), `ValidationError` (400), duplicate key `11000` (409), malformed JSON (400), JWT errors (401).
- **Express API Integration**: `/api/health`, 404 JSON envelope, seed fallback on `/api/events`, query validation on `/api/events` and `/api/events/calendar`, `/api/auth/register` validation, 401 enforcement on protected routes, and ObjectId validation on `/api/notifications/:id/read`.

### Frontend Production Build
```bash
npm run build
```

### Live End-to-End Smoke Scripts (requires MongoDB + running server)
Manual integration scripts are available under `server/scratch/`:
- `node server/scratch/testStage5.js` — share-link generation & unique click deduplication
- `node server/scratch/testStage6.js` — RSVP reminder updates, manual trigger, and notifications
- `node server/scratch/testStage7.js` — Socket.IO chat assistant & history persistence

### Notable Bugs Identified & Fixed During Verification
1. **Assistant intent precedence & city extraction bugs**:
   - `"cancel rsvp 1"` matched the `RSVP_EVENT` regex before `CANCEL_RSVP`, accidentally creating an RSVP instead of cancelling it. Fixed by evaluating `CANCEL_RSVP` first.
   - The city-extraction regex (`/\bin\s+.../`) required trailing whitespace at end-of-string and missed `today`/`tomorrow`/`weekend` terminators, returning `city: null` for queries like `"Find music events in San Francisco tomorrow"`. Fixed the lookahead and added regression tests.
2. **Calendar month range ignored**: `eventService.getCalendarCounts` passed `startDateTime` / `endDateTime`, which `ticketmasterService.fetchEventsFromTicketmaster` and `getFilteredSeedEvents` previously ignored. Added full range filtering to both.
3. **Reminder time parsing & atomic claim**: `reminderJob.js` previously produced `Invalid Date` if `time` already contained seconds (`HH:mm:ss`) and used non-atomic `rsvp.save()`. Added `parseEventStartDate` and atomic `findOneAndUpdate`.
4. **RSVP button state mismatch**: On `EventCard` and `EventDetail`, clicking *Interested* while already *Confirmed* deleted the RSVP instead of switching status to `interested`. Fixed to update status cleanly.
5. **Calendar timezone off-by-one**: `EventCalendar` compared UTC `toISOString()` against local year/month for highlighting "today". Switched to local date formatting.
6. **Hardcoded secrets / config duplication & missing error mapping**: Centralized `JWT_SECRET` and env defaults into `server/src/config/env.js` (with production guard), removed the exposed API key from this README, added Mongoose/JSON/JWT error normalization, and added Mongo ObjectId validation on notification reads.

---

## Known Limitations

- **In-Memory Cache & Chat Context**: `InMemoryCache` (`cache.js`) and assistant last-search context (`userSearchResultsMap` in `assistantService.js`) live in process memory, so they reset on server restart and are not shared across multiple server instances (Redis would be used in a multi-node production deployment).
- **Local Timezone Assumption for Reminders**: `reminderJob.js` interprets `eventSnapshot.date` + `time` in the server's local timezone rather than the event venue's IANA timezone.
- **No Automated Frontend Component Tests**: Frontend verification currently relies on Vite production builds and manual browser walkthroughs (Vitest / React Testing Library tests are not yet added).
- **No Full MongoDB CI Test Harness**: `npm test` runs unit tests and Express middleware/route tests without spinning up an isolated MongoDB instance (`mongodb-memory-server` is not configured).
- **Cookie-Based Visitor Tracking**: Unique share clicks use a `visitorId` HTTP-only cookie when a visitor isn't signed in, so clearing cookies or switching browsers counts as a new visitor.
- **Vercel Serverless Real-Time Features**: Vercel serves the REST API, but its serverless functions do not keep a Socket.IO connection or the reminder cron worker running. Deploy `server/src/server.js` on a persistent host and set `VITE_SOCKET_URL` to that public server URL to enable chat and live notifications. Without it, the production client disables Socket.IO instead of trying `localhost`.
- **Rate Limiting**: Express rate limiting (e.g., `express-rate-limit`) is not yet configured on auth or public endpoints.
- **Seed Fallback Scope**: When Ticketmaster API is unconfigured or returns zero results, search results fall back to the static dataset in `server/src/data/seedEvents.json`.

---

## Screenshots & Demonstration

- **Home Feed & Calendar Grid**

  ![EventPulse home feed and calendar](./docs/screenshots/home.png)

- **Sign-In Screen**

  ![EventPulse sign-in screen](./docs/screenshots/login.png)

- **Account Registration Screen**

  ![EventPulse account registration screen](./docs/screenshots/register.png)

- **Live Demo / Walkthrough Video**: Add the recorded presentation or deployed demo link before final submission.

---

## AI Development Experience (Code0 VS Code Extension)

The repository was developed with **Code0 2.3.5** (`frigga.code0`) active in VS Code. Code0 was used as a repository-aware IDE assistant; the implementation and final behavior were always checked independently through source review, terminal commands, tests, API calls, and browser verification.

### Visual Development Evidence

These screenshots verify the application screens that were reviewed during the Code0-assisted development and testing activities:

| Home / Calendar | Sign In | Registration |
| :---: | :---: | :---: |
| ![Home feed](./docs/screenshots/home.png) | ![Sign-in page](./docs/screenshots/login.png) | ![Registration page](./docs/screenshots/register.png) |

The screenshots are also available individually in [docs/screenshots/](./docs/screenshots/).

### Activity 1: Application Architecture & Request-Flow Understanding
- **How Code0 helped**: Used Code0's repository and code-navigation views to orient the React/Express/MongoDB structure and trace the flow from `client/src/pages/Home.jsx` through API modules, Express routes/controllers/services, and MongoDB models.
- **Independent verification**: Read the relevant route, service, model, and context files directly and traced public, protected, optional-auth, and Socket.IO paths.
- **Outcome**: Produced a clear mental model of the feature layers and kept server-side business logic and client-side presentation responsibilities correctly separated.

### Activity 2: API Validation & Central Error Handling
- **How Code0 helped**: Used repository context to identify route-validation files and shared error-mapping code, including `validateMiddleware.js`, `errorMiddleware.js`, and notification ObjectId validation.
- **Independent verification**: Ran `npm test` and inspected the Express integration assertions for health, 404, event fallback, malformed event queries, protected routes, and notification IDs.
- **Outcome**: Kept the API's consistent JSON envelope and verified normalized `400`, `401`, `409`, and `404` responses.

### Activity 3: React Calendar & Home Page Behavior
- **How Code0 helped**: Used Code0 to navigate `EventCalendar.jsx`, `Home.jsx`, and the event API module while reviewing month navigation, local-date formatting, loading states, and filter behavior.
- **Independent verification**: Reviewed the component state transitions and ran the Vite application in a browser. Confirmed month navigation, category/city controls, and event cards render correctly when the API is reachable.
- **Outcome**: The home page and custom calendar remained a dependency-free React implementation with local-date handling and server-provided daily counts.

### Activity 4: Testing, Debugging & Production Build
- **How Code0 helped**: Used Code0 repository context to locate the assistant, RSVP, reminder, cache, and middleware code involved in the discovered bugs and to identify the matching test coverage.
- **Independent verification**: Ran `npm test` (15 tests passed), `npm run build` (Vite production build completed), live health/API requests, and browser smoke checks. Fixed issues were also traced back to source and regression assertions.
- **Outcome**: Verified assistant intent precedence, city extraction, calendar ranges, reminder parsing, RSVP state transitions, and error mappings; the final test and build results passed.

### Activity 5: Documentation & Submission Evidence
- **How Code0 helped**: Used Code0 alongside VS Code file navigation to compare README and viva documentation against actual scripts, environment templates, API routes, and verification commands.
- **Independent verification**: Removed placeholders, confirmed package scripts and environment variable names, added a real browser screenshot, and independently ran each documented command.
- **Outcome**: The README now documents setup, installation, run commands, test/build verification, known limitations, screenshots, and the AI development process.

---

## Repository & Links

- **GitHub Repository**: https://github.com/Mitesh-Chaudhari44/event-finder-tracker
- **Demo Video / Deployment**: Local demo; no public deployment URL provided
- **Viva Notes**: See [VIVA_NOTES.md](./VIVA_NOTES.md)
