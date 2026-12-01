const mongoose = require('mongoose');

async function connectDB() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/messx';
  const dbName = process.env.MONGODB_DB_NAME || 'messx';
  mongoose.set('strictQuery', true);
  await mongoose.connect(uri, { dbName, serverSelectionTimeoutMS: 8000 });
  console.log(`[db] connected to ${uri.replace(/\/\/.*@/, '//***@')}`);
  return mongoose.connection;
}

module.exports = { connectDB };
