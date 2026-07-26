import test from 'node:test';
import assert from 'node:assert/strict';
import { signImageBuilderToken, signUserToken } from '../src/security/jwtService.js';
import { verifyImageBuilderMiddleware } from '../src/middleware/authMiddleware.js';

test('authMiddleware - allows valid Image Builder Bearer token', () => {
  const token = signImageBuilderToken({ role: 'image-builder-webhook' });
  let nextCalled = false;

  const req = {
    headers: {
      authorization: `Bearer ${token}`
    }
  };
  const res = {};
  const next = () => { nextCalled = true; };

  verifyImageBuilderMiddleware(req, res, next);
  assert.equal(nextCalled, true);
  assert.ok(req.user);
  assert.equal(req.user.role, 'image-builder-webhook');
});

test('authMiddleware - rejects request missing Authorization header', () => {
  let statusCode = null;
  let responseData = null;

  const req = { headers: {} };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
    }
  };
  const next = () => {};

  verifyImageBuilderMiddleware(req, res, next);
  assert.equal(statusCode, 401);
  assert.equal(responseData.error, 'Unauthorized: Missing authorization header');
});

test('authMiddleware - rejects token signed with User secret instead of Image Builder secret', () => {
  const token = signUserToken({ role: 'user' });
  let statusCode = null;
  let responseData = null;

  const req = {
    headers: {
      authorization: `Bearer ${token}`
    }
  };
  const res = {
    status(code) {
      statusCode = code;
      return this;
    },
    json(data) {
      responseData = data;
    }
  };
  const next = () => {};

  verifyImageBuilderMiddleware(req, res, next);
  assert.equal(statusCode, 401);
  assert.equal(responseData.error, 'Unauthorized: Invalid or expired Image Builder token');
});
