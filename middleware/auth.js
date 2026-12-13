function requireLogin(req, res, next) {
  if (!req.currentUser) return res.redirect('/login');
  next();
}

function requireAdmin(req, res, next) {
  if (!req.currentUser) return res.redirect('/login');
  if (req.currentUser.role !== 'admin') return res.redirect('/unauthorized');
  next();
}

function requireStaff(req, res, next) {
  if (!req.currentUser) return res.redirect('/login');
  if (req.currentUser.role !== 'staff') return res.redirect('/unauthorized');
  next();
}

module.exports = { requireLogin, requireAdmin, requireStaff };
