/**
 * Auth Tests
 *
 * These tests cover user registration and login flows.
 * We use supertest to make HTTP requests against the Express app
 * and mongodb-memory-server to spin up a throwaway database.
 */

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');

// Set test environment before loading the app so logging is silenced
process.env.NODE_ENV = 'test';
process.env.SESSION_SECRET = 'test_secret_not_for_production';

let mongoServer;
let app;

// Start an in-memory MongoDB before any tests run
beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  process.env.MONGODB_URI = mongoServer.getUri();

  // Import app AFTER setting MONGODB_URI so the connection uses our test DB
  app = require('../app');
  await new Promise((resolve) => setTimeout(resolve, 500)); // Give DB time to connect
});

// Wipe all documents between tests so state doesn't leak
afterEach(async () => {
  const collections = mongoose.connection.collections;
  for (const key in collections) {
    await collections[key].deleteMany({});
  }
});

// Tear down the in-memory DB when done
afterAll(async () => {
  await mongoose.disconnect();
  await mongoServer.stop();
});

// ─────────────────────────────────────────────────────
// SIGNUP
// ─────────────────────────────────────────────────────

describe('POST /auth/signup', () => {
  it('should create a new user and redirect to /todos', async () => {
    const res = await request(app).post('/auth/signup').send({
      username: 'testuser',
      password: 'password123',
      confirmPassword: 'password123',
    });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/todos');
  });

  it('should reject signup when passwords do not match', async () => {
    const res = await request(app).post('/auth/signup').send({
      username: 'testuser',
      password: 'password123',
      confirmPassword: 'different_password',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('Passwords do not match');
  });

  it('should reject signup with a duplicate username', async () => {
    // Create the first user
    await request(app).post('/auth/signup').send({
      username: 'existinguser',
      password: 'password123',
      confirmPassword: 'password123',
    });

    // Try to register again with the same username
    const res = await request(app).post('/auth/signup').send({
      username: 'existinguser',
      password: 'anotherpassword',
      confirmPassword: 'anotherpassword',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('already taken');
  });

  it('should reject a password shorter than 6 characters', async () => {
    const res = await request(app).post('/auth/signup').send({
      username: 'testuser',
      password: '123',
      confirmPassword: '123',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('at least 6 characters');
  });

  it('should reject signup when required fields are missing', async () => {
    const res = await request(app).post('/auth/signup').send({
      username: 'testuser',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('All fields are required');
  });
});

// ─────────────────────────────────────────────────────
// LOGIN
// ─────────────────────────────────────────────────────

describe('POST /auth/login', () => {
  // Register a user we can log in with
  beforeEach(async () => {
    await request(app).post('/auth/signup').send({
      username: 'loginuser',
      password: 'correctpassword',
      confirmPassword: 'correctpassword',
    });
  });

  it('should log in with correct credentials and redirect to /todos', async () => {
    const res = await request(app).post('/auth/login').send({
      username: 'loginuser',
      password: 'correctpassword',
    });

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/todos');
  });

  it('should reject login with the wrong password', async () => {
    const res = await request(app).post('/auth/login').send({
      username: 'loginuser',
      password: 'wrongpassword',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('Invalid username or password');
  });

  it('should reject login for a non-existent user', async () => {
    const res = await request(app).post('/auth/login').send({
      username: 'nobody',
      password: 'password123',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('Invalid username or password');
  });

  it('should reject login when fields are missing', async () => {
    const res = await request(app).post('/auth/login').send({
      username: 'loginuser',
    });

    expect(res.status).toBe(200);
    expect(res.text).toContain('required');
  });
});

// ─────────────────────────────────────────────────────
// AUTH PROTECTION
// ─────────────────────────────────────────────────────

describe('Auth protection', () => {
  it('should redirect unauthenticated users away from /todos', async () => {
    const res = await request(app).get('/todos');

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/auth/login');
  });

  it('should redirect logged-in users away from the login page', async () => {
    // First register and get the session cookie
    const signupRes = await request(app).post('/auth/signup').send({
      username: 'cookieuser',
      password: 'password123',
      confirmPassword: 'password123',
    });

    const cookie = signupRes.headers['set-cookie'];

    const res = await request(app).get('/auth/login').set('Cookie', cookie);

    expect(res.status).toBe(302);
    expect(res.headers.location).toBe('/todos');
  });
});
