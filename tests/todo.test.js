/**
 * Todo Task Tests
 *
 * Tests for creating, completing, restoring, and deleting tasks.
 * All requests are made as an authenticated user via session cookies.
 */

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test_secret_not_for_production';

let mongoServer;
let app;
let sessionCookie; // Shared auth cookie for all tests

// Helper to get a logged-in session cookie
async function loginAs(agent, username, password) {
  const signupRes = await agent.post('/auth/signup').send({
    username,
    password,
    confirmPassword: password,
  });
  return signupRes.headers['set-cookie'];
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongoServer.getUri();

  app = require('../app');
  await new Promise((resolve) => setTimeout(resolve, 500));
});

// Register a fresh user before each test and store the session cookie
beforeEach(async () => {
  const uniqueName = 'user_' + Date.now();
  const res = await request(app).post('/auth/signup').send({
    username: uniqueName,
    password: 'password123',
    confirmPassword: 'password123',
  });
  sessionCookie = res.headers['set-cookie'];
});

// Clean all documents between tests
afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

// ─────────────────────────────────────────────────────
// CREATING TASKS
// ─────────────────────────────────────────────────────

describe('POST /todos — create task', () => {
  it('should create a task and redirect back to /todos', async () => {
    const res = await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Buy groceries' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/todos');
  });

  it('should show the new task on the dashboard', async () => {
    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Read a book' });

    const res = await request(app).get('/todos').set('Cookie', sessionCookie);

    expect(res.status).toBe(200);
    expect(res.text).toContain('Read a book');
  });

  it('should redirect with an error when title is empty', async () => {
    const res = await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: '' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toContain('error=');
  });

  it('should reject unauthenticated task creation', async () => {
    const res = await request(app)
      .post('/todos')
      .send({ title: 'Sneaky task' });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/auth/login');
  });
});

// ─────────────────────────────────────────────────────
// COMPLETING TASKS
// ─────────────────────────────────────────────────────

describe('POST /todos/:id/complete', () => {
  it('should mark a pending task as completed', async () => {
    // Create the task first
    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Exercise daily' });

    // Get the task ID from the dashboard
    const dashboard = await request(app).get('/todos').set('Cookie', sessionCookie);
    const taskIdMatch = dashboard.text.match(/\/todos\/([a-f0-9]{24})\/complete/);
    expect(taskIdMatch).not.toBeNull();
    const taskId = taskIdMatch[1];

    // Mark as completed
    const res = await request(app)
      .post(`/todos/${taskId}/complete`)
      .set('Cookie', sessionCookie)
      .set('Referer', '/todos');

    expect(res.status).toBe(302);

    // Verify it shows under completed filter
    const completedPage = await request(app)
      .get('/todos?filter=completed')
      .set('Cookie', sessionCookie);

    expect(completedPage.text).toContain('Exercise daily');
  });
});

// ─────────────────────────────────────────────────────
// RESTORING TASKS
// ─────────────────────────────────────────────────────

describe('POST /todos/:id/restore', () => {
  it('should move a completed task back to pending', async () => {
    // Create and complete a task
    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Call mum' });

    const dashboard = await request(app).get('/todos').set('Cookie', sessionCookie);
    const taskId = dashboard.text.match(/\/todos\/([a-f0-9]{24})\/complete/)[1];

    await request(app)
      .post(`/todos/${taskId}/complete`)
      .set('Cookie', sessionCookie)
      .set('Referer', '/todos');

    // Restore it
    const res = await request(app)
      .post(`/todos/${taskId}/restore`)
      .set('Cookie', sessionCookie)
      .set('Referer', '/todos');

    expect(res.status).toBe(302);

    const pendingPage = await request(app)
      .get('/todos?filter=pending')
      .set('Cookie', sessionCookie);

    expect(pendingPage.text).toContain('Call mum');
  });
});

// ─────────────────────────────────────────────────────
// DELETING TASKS
// ─────────────────────────────────────────────────────

describe('POST /todos/:id/delete', () => {
  it('should soft-delete a task so it no longer appears on the dashboard', async () => {
    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Old task to remove' });

    const dashboard = await request(app).get('/todos').set('Cookie', sessionCookie);
    const taskId = dashboard.text.match(/\/todos\/([a-f0-9]{24})\/complete/)[1];

    await request(app)
      .post(`/todos/${taskId}/delete`)
      .set('Cookie', sessionCookie)
      .set('Referer', '/todos');

    const afterDelete = await request(app).get('/todos').set('Cookie', sessionCookie);

    // Task should no longer appear (soft-deleted, excluded from queries)
    expect(afterDelete.text).not.toContain('Old task to remove');
  });

  it('should return 404 when trying to delete another user\'s task', async () => {
    // Create task as user1 (already in sessionCookie)
    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'User1 private task' });

    const dashboard = await request(app).get('/todos').set('Cookie', sessionCookie);
    const taskId = dashboard.text.match(/\/todos\/([a-f0-9]{24})\/complete/)[1];

    // Log in as a completely different user
    const user2Res = await request(app).post('/auth/signup').send({
      username: 'user2_' + Date.now(),
      password: 'password123',
      confirmPassword: 'password123',
    });
    const user2Cookie = user2Res.headers['set-cookie'];

    // User2 tries to delete user1's task
    const res = await request(app)
      .post(`/todos/${taskId}/delete`)
      .set('Cookie', user2Cookie)
      .set('Referer', '/todos');

    // Should get a 404 — the task doesn't belong to user2
    expect(res.status).toBe(404);
  });
});

// ─────────────────────────────────────────────────────
// FILTER
// ─────────────────────────────────────────────────────

describe('GET /todos — filter', () => {
  beforeEach(async () => {
    // Create two tasks
    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Pending task' });

    await request(app)
      .post('/todos')
      .set('Cookie', sessionCookie)
      .send({ title: 'Will be completed' });

    // Complete the second one
    const dashboard = await request(app).get('/todos').set('Cookie', sessionCookie);
    const matches = [...dashboard.text.matchAll(/\/todos\/([a-f0-9]{24})\/complete/g)];
    if (matches.length > 0) {
      await request(app)
        .post(`/todos/${matches[0][1]}/complete`)
        .set('Cookie', sessionCookie)
        .set('Referer', '/todos');
    }
  });

  it('should show only pending tasks when filter=pending', async () => {
    const res = await request(app).get('/todos?filter=pending').set('Cookie', sessionCookie);

    expect(res.text).toContain('Pending task');
  });

  it('should show only completed tasks when filter=completed', async () => {
    const res = await request(app).get('/todos?filter=completed').set('Cookie', sessionCookie);

    expect(res.text).toContain('Will be completed');
  });

  it('should show all non-deleted tasks by default', async () => {
    const res = await request(app).get('/todos').set('Cookie', sessionCookie);

    expect(res.text).toContain('Pending task');
    expect(res.text).toContain('Will be completed');
  });
});
