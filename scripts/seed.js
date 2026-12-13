require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../database/connection');
const Employee = require('../models/employee');
const Department = require('../models/department');
const UserAccount = require('../models/userAccount');
const { encrypt } = require('../services/encryption');

async function seed() {
  const uri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/miku_cafe_people';
  const adminUsername = process.env.BOOTSTRAP_ADMIN_USERNAME;
  const adminPassword = process.env.BOOTSTRAP_ADMIN_PASSWORD;
  if (!adminUsername || !adminPassword || adminPassword.length < 10) {
    throw new Error('Set BOOTSTRAP_ADMIN_USERNAME and a BOOTSTRAP_ADMIN_PASSWORD of at least 10 characters.');
  }
  await connectDB(uri);

  const departments = await Promise.all([
    ['Barista team', 'The friendly faces making every cup with care.'],
    ['Kitchen', 'A little something delicious for every visit.'],
    ['Front of house', 'Making every guest feel right at home.'],
    ['Cafe leadership', 'Helping the whole cafe work beautifully together.'],
  ].map(([name, description]) => Department.findOneAndUpdate(
    { name },
    { $setOnInsert: { name, description } },
    { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
  )));

  if (!await UserAccount.exists({ username: adminUsername })) {
    await UserAccount.create({
      username: adminUsername,
      password: await UserAccount.hashPassword(adminPassword),
      role: 'admin',
    });
    console.log(`Created initial admin account "${adminUsername}".`);
  } else {
    console.log(`Admin account "${adminUsername}" already exists; left unchanged.`);
  }

  if (await Employee.countDocuments() === 0) {
    const records = [
      { employeeId: 'MC-001', name: 'Qucy Kawa', jobTitle: 'Lead Barista', department: departments[0], status: 'Active', email: 'ququ@example.test', phone: '+1 555 0101', startDate: '2025-03-12' },
      { employeeId: 'MC-002', name: 'Tuey Lee', jobTitle: 'Cafe Cook', department: departments[1], status: 'Active', email: 'tutu@example.test', phone: '+1 555 0102', startDate: '2025-05-04' },
      { employeeId: 'MC-003', name: 'Riri Zardon', jobTitle: 'Guest Experience Associate', department: departments[2], status: 'On leave', email: 'riri@example.test', phone: '+1 555 0103', startDate: '2025-07-19' },
    ];
    await Employee.insertMany(records.map((record) => ({
      employeeId: record.employeeId,
      name: record.name,
      jobTitle: record.jobTitle,
      department: record.department._id,
      status: record.status,
      startDate: record.startDate,
      contactEncrypted: encrypt(JSON.stringify({ email: record.email, phone: record.phone })),
    })));
    console.log('Added three fictional cafe team members.');
  } else {
    console.log('Employee records already exist; sample records were not added.');
  }
}

seed()
  .catch((error) => {
    console.error('Seed failed:', error.message);
    process.exitCode = 1;
  })
  .finally(async () => {
    await mongoose.disconnect();
  });
