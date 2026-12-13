const express = require('express');
const UserAccount = require('../models/userAccount');
const { requireStaff } = require('../middleware/auth');

const router = express.Router();

router.use(requireStaff);

router.get('/', (req, res) => {
  res.render('accounts/my-account', {
    title: 'My account',
    username: req.currentUser.username,
    error: null,
  });
});

router.post('/username', async (req, res, next) => {
  const username = String(req.body.username || '').trim().toLowerCase();
  try {
    const user = await UserAccount.findById(req.currentUser._id);
    if (!user) return res.redirect('/login');

    user.username = username;
    await user.save();
    res.redirect('/my-account?notice=Username%20updated%20successfully.');
  } catch (error) {
    if (error.name === 'ValidationError' || error.code === 11000) {
      return res.status(400).render('accounts/my-account', {
        title: 'My account',
        username,
        error: error.code === 11000 ? 'That username is already taken.' : error.message,
      });
    }
    next(error);
  }
});

module.exports = router;
