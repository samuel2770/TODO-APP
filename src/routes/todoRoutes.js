const express = require('express');
const router = express.Router();

const { getDashboard, createTask, completeTask, restoreTask, deleteTask } = require('../controllers/todoController');
const { requireAuth } = require('../middleware/auth');

// All todo routes require authentication
router.use(requireAuth);

router.get('/', getDashboard);
router.post('/', createTask);
router.post('/:id/complete', completeTask);
router.post('/:id/restore', restoreTask);
router.post('/:id/delete', deleteTask);

module.exports = router;
