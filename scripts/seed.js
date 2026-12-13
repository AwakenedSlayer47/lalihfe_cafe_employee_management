require('dotenv').config();

const mongoose = require('mongoose');
const connectDB = require('../database/connection');
const Employee = require('../models/employee');
const Department = require('../models/department');
const UserAccount = require('../models/userAccount');
const { encrypt } = require('../services/encryption');
const { temporaryPassword } = require('../services/employeeIdentity');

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

  const records = [
    { employeeId: 'MC-001', name: 'Julius Asar', jobTitle: 'Lead Barista', department: departments[0], status: 'Active', email: 'ferd@example.test', phone: '+1 555 0101', startDate: '2025-03-12' },
    { employeeId: 'MC-002', name: 'Adolf Addidas', jobTitle: 'Cafe Cook', department: departments[1], status: 'Active', email: 'adol@example.test', phone: '+1 555 0102', startDate: '2025-05-04' },
    { employeeId: 'MC-003', name: 'Napoleon Bonakid', jobTitle: 'Guest Experience Associate', department: departments[2], status: 'On leave', email: 'napo@example.test', phone: '+1 555 0103', startDate: '2025-07-19' },
    { employeeId: 'MC-004', name: 'Joseph Joestar', jobTitle: 'Manager', department: departments[1], status: 'Active', email: 'jose@example.test', phone: '+1 555 0104', startDate: '2026-12-14' },
  ];

  const temporaryLogins = [];
  for (const record of records) {
    const employee = await Employee.findOneAndUpdate(
      { employeeId: record.employeeId },
      {
        $setOnInsert: {
          employeeId: record.employeeId,
          name: record.name,
          jobTitle: record.jobTitle,
          department: record.department._id,
          status: record.status,
          startDate: record.startDate,
          contactEncrypted: encrypt(JSON.stringify({ email: record.email, phone: record.phone })),
        },
      },
      { upsert: true, returnDocument: 'after', setDefaultsOnInsert: true }
    );

    const linkedAccount = await UserAccount.findOne({ employee: employee._id });
    if (linkedAccount) {
      if (linkedAccount.role !== 'staff') {
        throw new Error(`Employee ${employee.employeeId} is linked to a non-Staff account.`);
      }
      continue;
    }

    const username = employee.employeeId.toLowerCase();
    const existingAccount = await UserAccount.findOne({ username });
    if (existingAccount) {
      if (existingAccount.role !== 'staff' || existingAccount.employee) {
        throw new Error(`Cannot link ${username}: that username belongs to a different account.`);
      }
      existingAccount.employee = employee._id;
      await existingAccount.save();
      console.log(`Linked existing Staff account "${username}" to ${employee.employeeId}.`);
      continue;
    }

    const password = temporaryPassword(employee.name, employee.employeeId);
    await UserAccount.create({
      username,
      password: await UserAccount.hashPassword(password),
      role: 'staff',
      employee: employee._id,
      mustChangePassword: true,
    });
    temporaryLogins.push(`${username} / ${password}`);
  }

  if (temporaryLogins.length) {
    console.log(`New sample Staff temporary logins (change password at first sign-in): ${temporaryLogins.join('; ')}`);
  } else {
    console.log('All sample employee records and their Staff accounts already exist; existing data was left unchanged.');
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
