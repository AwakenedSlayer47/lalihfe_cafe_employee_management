const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: [50, 'Department name must be 50 characters or fewer.'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [160, 'Description must be 160 characters or fewer.'],
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Department', departmentSchema);
