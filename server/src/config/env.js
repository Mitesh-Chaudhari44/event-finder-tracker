const DEV_JWT_FALLBACK = 'super_secret_jwt_key_event_finder_2026';

const ALLOWED_REMINDER_MINUTES = [15, 30, 60, 120, 1440];

const getJwtSecret = () => {
  if (process.env.JWT_SECRET) {
    return process.env.JWT_SECRET;
  }
  if (process.env.NODE_ENV === 'production') {
    throw new Error('JWT_SECRET environment variable must be set in production');
  }
  return DEV_JWT_FALLBACK;
};

module.exports = {
  PORT: process.env.PORT || 5000,
  MONGO_URI: process.env.MONGO_URI || 'mongodb://localhost:27017/event_finder_tracker',
  CLIENT_URL: process.env.CLIENT_URL || 'http://localhost:5173',
  SERVER_PUBLIC_URL: process.env.SERVER_PUBLIC_URL || `http://localhost:${process.env.PORT || 5000}`,
  ALLOWED_REMINDER_MINUTES,
  getJwtSecret,
};
