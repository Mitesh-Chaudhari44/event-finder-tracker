const mongoose = require('mongoose');

let connectionPromise;

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) {
    return mongoose.connection;
  }

  if (!connectionPromise) {
    const mongoUri = process.env.MONGO_URI || 'mongodb://localhost:27017/event_finder_tracker';
    connectionPromise = mongoose.connect(mongoUri)
      .then((conn) => {
        console.log(`MongoDB Connected: ${conn.connection.host}`);
        return conn.connection;
      })
      .catch((error) => {
        connectionPromise = null;
        throw error;
      });
  }

  await connectionPromise;

  if (mongoose.connection.readyState !== 1) {
    connectionPromise = null;
    return connectDB();
  }

  return mongoose.connection;
};

module.exports = connectDB;
