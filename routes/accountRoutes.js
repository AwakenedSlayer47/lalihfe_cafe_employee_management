const express = require('express');
const UserAccount = require('../models/userAccount');
const { requireLogin, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireLogin, requireAdmin);

router.get('/', async (req, res, next) => {
  try {
    const accounts = await UserAccount.find().select('username role createdAt').sort({ username: 1 });
    res.render('accounts/index', { title: 'Staff accounts', accounts, error: null, formData: {} });
  } catch (error) {
    next(error);
  }
});

router.post('/', async (req, res, next) => {
  const formData = {
    username: String(req.body.username || '').trim(),
    role: ['admin', 'staff'].includes(req.body.role) ? req.body.role : 'staff',
  };
  const password = String(req.body.password || '');
  try {
    if (password.length < 10) {
      const accounts = await UserAccount.find().select('username role createdAt').sort({ username: 1 });
      return res.status(400).render('accounts/index', {
        title: 'Staff accounts',
        accounts,
        error: 'Use a password with at least 10 characters.',
        formData,
      });
    }
    const user = new UserAccount({
      ...formData,
      password: await UserAccount.hashPassword(password),
    });
    await user.save();
    res.redirect('/accounts?notice=Account%20created%20successfully.');
  } catch (error) {
    if (error.name === 'ValidationError' || error.code === 11000) {
      const accounts = await UserAccount.find().select('username role createdAt').sort({ username: 1 });
      return res.status(400).render('accounts/index', {
        title: 'Staff accounts',
        accounts,
        error: error.code === 11000 ? 'That username is already taken.' : error.message,
        formData,
      });
    }
    next(error);
  }
});

module.exports = router;
