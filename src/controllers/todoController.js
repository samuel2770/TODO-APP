const { Task } = require('../models/Task');
const logger = require('../config/logger');
const { createError } = require('../middleware/errorHandler');

// GET /todos — show all tasks for the logged-in user
async function getDashboard(req, res, next) {
  try {
    const { filter } = req.query;
    const userId = req.session.userId;

    // Build the query — only show non-deleted tasks by default
    let statusFilter = { $in: ['pending', 'completed'] };
    if (filter === 'pending') statusFilter = 'pending';
    if (filter === 'completed') statusFilter = 'completed';

    const tasks = await Task.find({ userId, status: statusFilter })
      .sort({ createdAt: -1 }) // Newest first
      .lean(); // Plain objects, faster for rendering

    // Count each status for the summary badges
    const [pendingCount, completedCount] = await Promise.all([
      Task.countDocuments({ userId, status: 'pending' }),
      Task.countDocuments({ userId, status: 'completed' }),
    ]);

    logger.debug('Dashboard loaded', {
      userId,
      filter: filter || 'all',
      taskCount: tasks.length,
    });

    res.render('dashboard', {
      title: 'My Tasks',
      tasks,
      filter: filter || 'all',
      pendingCount,
      completedCount,
      username: req.session.username,
    });
  } catch (error) {
    next(error);
  }
}

// POST /todos — create a new task
async function createTask(req, res, next) {
  try {
    const { title, description } = req.body;
    const userId = req.session.userId;

    if (!title || !title.trim()) {
      // Redirect back with an error query param rather than crashing
      return res.redirect('/todos?error=Title+is+required');
    }

    const task = await Task.create({
      userId,
      title: title.trim(),
      description: description?.trim() || '',
      status: 'pending',
    });

    logger.info('Task created', { taskId: task._id, userId, title: task.title });

    res.redirect('/todos');
  } catch (error) {
    if (error.name === 'ValidationError') {
      const message = Object.values(error.errors)[0].message;
      return res.redirect(`/todos?error=${encodeURIComponent(message)}`);
    }
    next(error);
  }
}

// POST /todos/:id/complete — mark a task as completed
async function completeTask(req, res, next) {
  try {
    const task = await findTaskForUser(req.params.id, req.session.userId);

    if (task.status === 'deleted') {
      return res.redirect('/todos?error=Cannot+update+a+deleted+task');
    }

    task.status = 'completed';
    await task.save();

    logger.info('Task marked completed', { taskId: task._id, userId: req.session.userId });

    res.redirect('back');
  } catch (error) {
    next(error);
  }
}

// POST /todos/:id/restore — move a completed task back to pending
async function restoreTask(req, res, next) {
  try {
    const task = await findTaskForUser(req.params.id, req.session.userId);

    task.status = 'pending';
    await task.save();

    logger.info('Task restored to pending', { taskId: task._id, userId: req.session.userId });

    res.redirect('back');
  } catch (error) {
    next(error);
  }
}

// POST /todos/:id/delete — soft-delete a task (status = 'deleted')
async function deleteTask(req, res, next) {
  try {
    const task = await findTaskForUser(req.params.id, req.session.userId);

    task.status = 'deleted';
    await task.save();

    logger.info('Task soft-deleted', { taskId: task._id, userId: req.session.userId });

    res.redirect('back');
  } catch (error) {
    next(error);
  }
}

// Helper: find a task that belongs to this user, throw a 404 if not found
async function findTaskForUser(taskId, userId) {
  const task = await Task.findOne({ _id: taskId, userId });
  if (!task) {
    throw createError('Task not found', 404);
  }
  return task;
}

module.exports = { getDashboard, createTask, completeTask, restoreTask, deleteTask };
