const express = require('express');
const controller = require('../controllers/employeeController');
const { requireLogin, requireAdmin } = require('../middleware/auth');

const router = express.Router();

router.use(requireLogin);
router.get('/', controller.index);
router.get('/new', requireAdmin, controller.createForm);
router.post('/', requireAdmin, controller.create);
router.get('/:id/edit', controller.editForm);
router.post('/:id/update', controller.update);
router.post('/:id/delete', requireAdmin, controller.remove);
router.get('/:id', controller.show);

module.exports = router;
