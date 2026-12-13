require('dotenv').config();

const createError = require('http-errors');
const express = require('express');
const path = require('path');
const cookieParser = require('cookie-parser');
const logger = require('morgan');
const session = require('express-session');
const { MongoStore } = require('connect-mongo');
const connectDB = require('./database/connection');
const UserAccount = require('./models/userAccount');
const { decrypt } = require('./services/encryption');
const employeeRoutes = require('./routes/employeeRoutes');
const accountRoutes = require('./routes/accountRoutes');
const myAccountRoutes = require('./routes/myAccountRoutes');

const app = express();
const databaseUri = process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/miku_cafe_people';
const sessionSecret = process.env.SESSION_SECRET;

if (!sessionSecret) {
  throw new Error('SESSION_SECRET must be set in the environment.');
}

app.set('trust proxy', 1);
app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'ejs');

connectDB(databaseUri);

app.use(logger('dev'));
app.use(express.json());
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(express.static(path.join(__dirname, 'public')));
app.use(
  session({
    name: 'miku-cafe.sid',
    secret: sessionSecret,
    resave: false,
    saveUninitialized: false,
    store: MongoStore.create({
      mongoUrl: databaseUri,
      collectionName: 'sessions',
      ttl: 60 * 60 * 8,
    }),
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      maxAge: 1000 * 60 * 60 * 8,
    },
  })
);

app.use(async (req, res, next) => {
  try {
    res.locals.currentUser = null;
    res.locals.notice = req.query.notice || '';
    res.locals.staffCredentials = null;
    if (req.session.userId) {
      const user = await UserAccount.findById(req.session.userId)
        .select('username role employee mustChangePassword')
        .populate('employee', 'name employeeId status');
      if (!user) {
        return req.session.destroy((error) => {
          if (error) return next(error);
          next();
        });
      }
      req.currentUser = user;
      res.locals.currentUser = user;
    }
    if (req.session.staffCredentials) {
      res.locals.staffCredentials = {
        ...req.session.staffCredentials,
        password: decrypt(req.session.staffCredentials.passwordEncrypted),
      };
      delete req.session.staffCredentials;
    }
    next();
  } catch (error) {
    next(error);
  }
});

app.use((req, res, next) => {
  if (
    req.currentUser &&
    req.currentUser.mustChangePassword &&
    !['/change-password', '/logout'].includes(req.path)
  ) {
    return res.redirect('/change-password');
  }
  next();
});

app.get('/', (req, res) => {
  if (!req.currentUser) return res.redirect('/login');
  res.redirect('/dashboard');
});

app.get('/login', (req, res) => {
  if (req.currentUser) {
    return res.redirect(req.currentUser.mustChangePassword ? '/change-password' : '/dashboard');
  }
  res.render('auth/login', { error: null, username: '' });
});

app.post('/login', async (req, res, next) => {
  const username = String(req.body.username || '').trim();
  const password = String(req.body.password || '');
  try {
    const user = await UserAccount.findOne({ username }).select('+password');
    if (!user || !(await user.comparePassword(password))) {
      return res.status(401).render('auth/login', {
        error: 'Those sign-in details did not match. Please try again.',
        username,
      });
    }

    req.session.regenerate((error) => {
      if (error) return next(error);
      req.session.userId = user._id.toString();
      req.session.save((saveError) => {
        if (saveError) return next(saveError);
        res.redirect(user.mustChangePassword ? '/change-password' : '/dashboard');
      });
    });
  } catch (error) {
    next(error);
  }
});

app.get('/change-password', require('./middleware/auth').requireLogin, (req, res) => {
  res.render('auth/change-password', { title: 'Choose a new password', error: null });
});

app.post('/change-password', require('./middleware/auth').requireLogin, async (req, res, next) => {
  const password = String(req.body.password || '');
  const confirmation = String(req.body.confirmPassword || '');
  if (password.length < 12) {
    return res.status(400).render('auth/change-password', {
      title: 'Choose a new password',
      error: 'Choose a password with at least 12 characters.',
    });
  }
  if (password !== confirmation) {
    return res.status(400).render('auth/change-password', {
      title: 'Choose a new password',
      error: 'The passwords do not match.',
    });
  }

  try {
    const user = await UserAccount.findById(req.currentUser._id);
    if (!user) return res.redirect('/login');
    user.password = await UserAccount.hashPassword(password);
    user.mustChangePassword = false;
    await user.save();
    res.redirect('/dashboard?notice=Your%20password%20has%20been%20updated.');
  } catch (error) {
    next(error);
  }
});

app.post('/logout', (req, res, next) => {
  req.session.destroy((error) => {
    if (error) return next(error);
    res.clearCookie('miku-cafe.sid');
    res.redirect('/login');
  });
});

const { requireLogin } = require('./middleware/auth');
const Employee = require('./models/employee');
const Department = require('./models/department');
const Attendance = require('./models/attendance');

app.get('/dashboard', requireLogin, async (req, res, next) => {
  try {
    const [employeeCount, activeCount, departmentCount, recentEmployees, openShiftCount] = await Promise.all([
      Employee.countDocuments(),
      Employee.countDocuments({ status: 'Active' }),
      Department.countDocuments(),
      Employee.find().populate('department', 'name').sort({ createdAt: -1 }).limit(5),
      Attendance.countDocuments({ clockOut: null }),
    ]);
    const openShift = req.currentUser.employee
      ? await Attendance.findOne({ employee: req.currentUser.employee._id, clockOut: null })
      : null;
    res.render('dashboard', {
      title: 'Dashboard',
      employeeCount,
      activeCount,
      departmentCount,
      recentEmployees: recentEmployees.map((employee) => employee.toObject()),
      openShift,
      openShiftCount,
    });
  } catch (error) {
    next(error);
  }
});

app.use('/employees', employeeRoutes);
app.use('/accounts', accountRoutes);
app.use('/my-account', myAccountRoutes);
app.use('/attendance', require('./routes/attendanceRoutes'));

app.get('/unauthorized', (req, res) => {
  res.status(403).render('unauthorized');
});

app.use((req, res, next) => next(createError(404)));

app.use((err, req, res, next) => {
  res.locals.message = err.message;
  res.locals.error = req.app.get('env') === 'development' ? err : {};
  res.status(err.status || 500);
  res.render('error');
});

module.exports = app;
