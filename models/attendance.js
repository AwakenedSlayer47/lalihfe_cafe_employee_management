const mongoose = require('mongoose');

const attendanceSchema = new mongoose.Schema(
  {
    employee: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Employee',
      required: true,
    },
    clockIn: {
      type: Date,
      required: true,
      default: Date.now,
    },
    clockOut: {
      type: Date,
      default: null,
      validate: {
        validator(value) {
          return value === null || !this.clockIn || value >= this.clockIn;
        },
        message: 'Clock-out must be after clock-in.',
      },
    },
  },
  { timestamps: true }
);

attendanceSchema.index(
  { employee: 1 },
  {
    unique: true,
    partialFilterExpression: { clockOut: null },
    name: 'one_open_shift_per_employee',
  }
);

module.exports = mongoose.model('Attendance', attendanceSchema);
