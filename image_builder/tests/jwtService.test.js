import test from 'node:test';
import assert from 'node:assert/strict';
import {
  signImageBuilderToken,
  verifyImageBuilderToken,
  signUserToken,
  verifyUserToken
} from '../src/security/jwtService.js';

test('jwtService - signs and verifies Image Builder tokens', () => {
  const payload = { workspaceId: 'ws-123', role: 'image-builder' };
  const token = signImageBuilderToken(payload);
  assert.ok(typeof token === 'string' && token.length > 0);

  const decoded = verifyImageBuilderToken(token);
  assert.equal(decoded.workspaceId, 'ws-123');
  assert.equal(decoded.role, 'image-builder');
  assert.equal(decoded.iss, 'devspaces');
});

test('jwtService - signs and verifies User tokens', () => {
  const payload = { userId: 'usr-456', email: 'test@example.com' };
  const token = signUserToken(payload);
  assert.ok(typeof token === 'string' && token.length > 0);

  const decoded = verifyUserToken(token);
  assert.equal(decoded.userId, 'usr-456');
  assert.equal(decoded.email, 'test@example.com');
  assert.equal(decoded.iss, 'devspaces');
});

test('jwtService - Image Builder token fails verification with User secret', () => {
  const payload = { workspaceId: 'ws-123' };
  const token = signImageBuilderToken(payload);

  assert.throws(() => {
    verifyUserToken(token);
  });
});

test('jwtService - invalid token throws error', () => {
  assert.throws(() => {
    verifyImageBuilderToken('invalid.jwt.token');
  });
});
