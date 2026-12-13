const test = require('node:test');
const assert = require('node:assert/strict');
const { requireAdmin, requireStaff } = require('../middleware/auth');

function responseStub() {
  return {
    location: null,
    redirect(location) {
      this.location = location;
    },
  };
}

test('admin middleware sends unauthenticated visitors to login', () => {
  const res = responseStub();
  let continued = false;
  requireAdmin({ currentUser: null }, res, () => { continued = true; });

  assert.equal(res.location, '/login');
  assert.equal(continued, false);
});

test('admin middleware denies Staff and permits Admin', () => {
  const staffResponse = responseStub();
  requireAdmin({ currentUser: { role: 'staff' } }, staffResponse, () => assert.fail('Staff must not continue'));
  assert.equal(staffResponse.location, '/unauthorized');

  let continued = false;
  requireAdmin({ currentUser: { role: 'admin' } }, responseStub(), () => { continued = true; });
  assert.equal(continued, true);
});

test('staff middleware denies Admin and permits Staff', () => {
  const adminResponse = responseStub();
  requireStaff({ currentUser: { role: 'admin' } }, adminResponse, () => assert.fail('Admin must not continue'));
  assert.equal(adminResponse.location, '/unauthorized');

  let continued = false;
  requireStaff({ currentUser: { role: 'staff' } }, responseStub(), () => { continued = true; });
  assert.equal(continued, true);
});
