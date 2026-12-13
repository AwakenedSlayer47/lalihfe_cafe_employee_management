const express = require('express');
const Attendance = require('../models/attendance');
const {
  formatDuration,
  formatDurationMinutes,
  minutesWorkedOnDay,
} = require('../services/attendanceTime');
const { requireLogin } = require('../middleware/auth');

const router = express.Router();

router.use(requireLogin);

function attendanceNotice(message) {
  return `/attendance?notice=${encodeURIComponent(message)}`;
}

function linkedEmployee(req, res) {
  const employee = req.currentUser.employee;
  if (!employee) {
    res.redirect(attendanceNotice('This login is not linked to an employee record. Ask an Admin for help.'));
    return null;
  }
  return employee;
}

router.get('/', async (req, res, next) => {
  try {
    const isAdmin = req.currentUser.role === 'admin';
    const employee = req.currentUser.employee || null;
    const filter = isAdmin ? {} : employee ? { employee: employee._id } : { employee: null };
    const timeZone = process.env.TZ || Intl.DateTimeFormat().resolvedOptions().timeZone;
    const [records, openShift] = await Promise.all([
      Attendance.find(filter)
        .populate({
          path: 'employee',
          select: 'name employeeId department',
          populate: { path: 'department', select: 'name' },
        })
        .sort({ clockIn: -1 })
        .limit(isAdmin ? 100 : 30),
      employee ? Attendance.findOne({ employee: employee._id, clockOut: null }) : null,
    ]);
    const now = new Date();

    res.render('attendance/index', {
      title: 'Time & attendance',
      records,
      employee,
      openShift,
      isAdmin,
      formatDuration,
      formatDurationMinutes,
      dailyTotalMinutes: employee ? minutesWorkedOnDay(records, now, timeZone) : 0,
      timeZone,
      today: now,
    });
  } catch (error) {
    next(error);
  }
});

router.post('/clock-in', async (req, res, next) => {
  const employee = linkedEmployee(req, res);
  if (!employee) return;
  if (employee.status !== 'Active') {
    return res.redirect(attendanceNotice('Only Active team members can clock in.'));
  }

  try {
    const openShift = await Attendance.findOne({ employee: employee._id, clockOut: null });
    if (openShift) {
      return res.redirect(attendanceNotice('You are already clocked in. Clock out before starting another shift.'));
    }

    await Attendance.create({ employee: employee._id, clockIn: new Date() });
    res.redirect(attendanceNotice('You are clocked in. Have a lovely shift!'));
  } catch (error) {
    if (error.code === 11000) {
      return res.redirect(attendanceNotice('You are already clocked in. Clock out before starting another shift.'));
    }
    next(error);
  }
});

router.post('/clock-out', async (req, res, next) => {
  const employee = linkedEmployee(req, res);
  if (!employee) return;

  try {
    const attendance = await Attendance.findOneAndUpdate(
      { employee: employee._id, clockOut: null },
      { $set: { clockOut: new Date() } },
      { returnDocument: 'after', runValidators: true }
    );
    if (!attendance) {
      return res.redirect(attendanceNotice('There is no open shift to clock out from.'));
    }
    res.redirect(attendanceNotice('You are clocked out. Thank you for your work!'));
  } catch (error) {
    next(error);
  }
});

module.exports = router;
