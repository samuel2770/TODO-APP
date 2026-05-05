const mongoose = require('mongoose');

const TASK_STATUSES = ['pending', 'completed', 'deleted'];

const taskSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Task must belong to a user'],
      index: true, // Index for faster queries by user
    },
    title: {
      type: String,
      required: [true, 'Task title is required'],
      trim: true,
      minlength: [1, 'Title cannot be empty'],
      maxlength: [200, 'Title cannot exceed 200 characters'],
    },
    description: {
      type: String,
      trim: true,
      maxlength: [1000, 'Description cannot exceed 1000 characters'],
      default: '',
    },
    status: {
      type: String,
      enum: {
        values: TASK_STATUSES,
        message: 'Status must be one of: pending, completed, deleted',
      },
      default: 'pending',
    },
  },
  {
    timestamps: true,
  }
);

// Compound index: fast lookups for a user's tasks by status
taskSchema.index({ userId: 1, status: 1 });

const Task = mongoose.model('Task', taskSchema);

module.exports = { Task, TASK_STATUSES };
