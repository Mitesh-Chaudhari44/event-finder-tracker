const cron = require('node-cron');
const Rsvp = require('../models/Rsvp');
const Notification = require('../models/Notification');
const { emitToUserRoom } = require('../sockets/socketManager');

/**
 * Parse event date (YYYY-MM-DD) and time (HH:mm or HH:mm:ss) safely
 */
const parseEventStartDate = (dateStr, timeStr = '19:00') => {
  if (!dateStr) return null;
  const normalizedTime = /^\d{2}:\d{2}:\d{2}$/.test(timeStr)
    ? timeStr
    : /^\d{2}:\d{2}$/.test(timeStr)
    ? `${timeStr}:00`
    : '19:00:00';
  const parsed = new Date(`${dateStr}T${normalizedTime}`);
  return isNaN(parsed.getTime()) ? null : parsed;
};

/**
 * Scan database for due reminders, create Notification documents & emit socket events
 */
const checkAndTriggerReminders = async () => {
  const now = new Date();
  const nowMs = now.getTime();

  // Find all RSVPs with active, unnotified reminders
  const rsvps = await Rsvp.find({
    'reminder.enabled': true,
    'reminder.notified': false,
  });

  const triggered = [];

  for (const rsvp of rsvps) {
    const { eventSnapshot, reminder } = rsvp;
    if (!eventSnapshot || !eventSnapshot.date) continue;

    const eventStart = parseEventStartDate(eventSnapshot.date, eventSnapshot.time);
    if (!eventStart) continue;

    const leadTimeMs = (reminder.remindBeforeMinutes || 60) * 60 * 1000;
    const reminderDueMs = eventStart.getTime() - leadTimeMs;

    // Trigger if reminder lead time has arrived AND event is still in the future
    if (reminderDueMs <= nowMs && eventStart.getTime() > nowMs) {
      // Atomically claim this reminder so concurrent workers cannot send duplicates
      const claimed = await Rsvp.findOneAndUpdate(
        { _id: rsvp._id, 'reminder.enabled': true, 'reminder.notified': false },
        { $set: { 'reminder.notified': true } },
        { new: true }
      );
      if (!claimed) continue;

      const notification = await Notification.create({
        user: rsvp.user,
        title: `Reminder: ${eventSnapshot.title}`,
        message: `Your event "${eventSnapshot.title}" is starting in ${reminder.remindBeforeMinutes} minutes at ${eventSnapshot.venue}!`,
        eventId: rsvp.eventId,
        read: false,
      });

      // Emit real-time socket notification to owner's room
      emitToUserRoom(rsvp.user, 'reminder:due', notification.toJSON());

      triggered.push(notification.toJSON());
    }
  }

  return {
    checkedCount: rsvps.length,
    triggeredCount: triggered.length,
    notifications: triggered,
  };
};

/**
 * Start recurring cron job (runs every 1 minute)
 */
const startReminderJob = () => {
  console.log('[Cron Job]: Reminder background worker initialized (* * * * *)');

  cron.schedule('* * * * *', async () => {
    try {
      const res = await checkAndTriggerReminders();
      if (res.triggeredCount > 0) {
        console.log(`[Cron Job]: Triggered ${res.triggeredCount} event reminders.`);
      }
    } catch (err) {
      console.error('[Cron Job Error]:', err.message);
    }
  });
};

module.exports = {
  checkAndTriggerReminders,
  startReminderJob,
  parseEventStartDate,
};
