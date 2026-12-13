require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../database/connection');
const UserAccount = require('../models/userAccount');

async function resetAdmin() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/miku_cafe_people';
  const username = String(process.env.BOOTSTRAP_ADMIN_USERNAME || '').trim();
  const password = process.env.BOOTSTRAP_ADMIN_PASSWORD || '';

  if (!username || password.length < 10) {
    throw new Error('Set BOOTSTRAP_ADMIN_USERNAME and a BOOTSTRAP_ADMIN_PASSWORD of at least 10 characters.');
  }

  await connectDB(uri);
  const passwordHash = await UserAccount.hashPassword(password);
  const account = await UserAccount.findOneAndUpdate(
    { username },
    { $set: { password: passwordHash, role: 'admin' } },
    { returnDocument: 'after', runValidators: true, upsert: true, setDefaultsOnInsert: true }
  );

  console.log(`Admin account "${account.username}" is ready. Password was not displayed.`);
}

resetAdmin()
  .catch((error) => {
    console.error('Admin reset failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
