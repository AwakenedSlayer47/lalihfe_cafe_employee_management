const mongoose = require('mongoose');

const employeeSchema = new mongoose.Schema(
  {
    employeeId: {
      type: String,
      required: [true, 'Employee ID is required.'],
      unique: true,
      trim: true,
      uppercase: true,
      maxlength: [20, 'Employee ID must be 20 characters or fewer.'],
    },
    name: {
      type: String,
      required: [true, 'Employee name is required.'],
      trim: true,
      minlength: [2, 'Name must be at least 2 characters.'],
      maxlength: [80, 'Name must be 80 characters or fewer.'],
    },
    jobTitle: {
      type: String,
      required: [true, 'Job title is required.'],
      trim: true,
      maxlength: [60, 'Job title must be 60 characters or fewer.'],
    },
    department: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Department',
      required: [true, 'Department is required.'],
    },
    status: {
      type: String,
      enum: ['Active', 'On leave', 'Inactive'],
      default: 'Active',
      required: true,
    },
    contactEncrypted: {
      type: String,
      required: true,
      select: false,
    },
    startDate: {
      type: Date,
      required: [true, 'Start date is required.'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Employee', employeeSchema);
