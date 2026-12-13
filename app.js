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
const employeeRoutes = require('./routes/employeeRoutes');
const accountRoutes = require('./routes/accountRoutes');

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
    if (req.session.userId) {
      const user = await UserAccount.findById(req.session.userId).select('username role');
      if (!user) {
        return req.session.destroy((error) => {
          if (error) return next(error);
          next();
        });
      }
      req.currentUser = user;
      res.locals.currentUser = user;
    }
    next();
  } catch (error) {
    next(error);
  }
});

app.get('/', (req, res) => {
  if (!req.currentUser) return res.redirect('/login');
  res.redirect('/dashboard');
});

app.get('/login', (req, res) => {
  if (req.currentUser) return res.redirect('/dashboard');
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
        res.redirect('/dashboard');
      });
    });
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

app.get('/dashboard', requireLogin, async (req, res, next) => {
  try {
    const [employeeCount, activeCount, departmentCount, recentEmployees] = await Promise.all([
      Employee.countDocuments(),
      Employee.countDocuments({ status: 'Active' }),
      Department.countDocuments(),
      Employee.find().populate('department', 'name').sort({ createdAt: -1 }).limit(5),
    ]);
    res.render('dashboard', {
      title: 'Dashboard',
      employeeCount,
      activeCount,
      departmentCount,
      recentEmployees: recentEmployees.map((employee) => employee.toObject()),
    });
  } catch (error) {
    next(error);
  }
});

app.use('/employees', employeeRoutes);
app.use('/accounts', accountRoutes);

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
