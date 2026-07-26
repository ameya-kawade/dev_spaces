import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { initDb, closeDb } from '../src/db/db.js';
import { WorkspaceRepository } from '../src/repositories/workspaceRepository.js';
import { WorkspaceService } from '../src/services/workspaceService.js';
import { createWorkspaceRouter } from '../src/controllers/workspaceController.js';
import { signImageBuilderToken, signUserToken } from '../src/security/jwtService.js';

async function setupTestApp() {
  const db = await initDb(':memory:');
  const repo = new WorkspaceRepository(db);
  const mockQueue = { add: async () => ({ id: 'job-mock-1' }) };
  const service = new WorkspaceService({ repo, queue: mockQueue });

  const app = express();
  app.use(express.json());
  app.use('/api', createWorkspaceRouter(service));

  return { app, repo, service, db };
}

test('POST /api/workspaces - creates workspace and returns 201', async () => {
  const { app, db } = await setupTestApp();

  const server = app.listen(0);
  const port = server.address().port;
  const url = `http://localhost:${port}/api/workspaces`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'api-test-ws',
      language: 'nodejs',
      languageVersion: '22',
      packages: ['git']
    })
  });

  assert.equal(res.status, 201);
  const data = await res.json();
  assert.ok(data.workspaceId);
  assert.equal(data.status, 'queued');

  server.close();
  await closeDb(db);
});

test('POST /api/workspaces - returns 400 on invalid payload', async () => {
  const { app, db } = await setupTestApp();

  const server = app.listen(0);
  const port = server.address().port;
  const url = `http://localhost:${port}/api/workspaces`;

  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ name: '' }) // Missing language
  });

  assert.equal(res.status, 400);
  const data = await res.json();
  assert.ok(data.error);

  server.close();
  await closeDb(db);
});

test('GET /api/workspaces/:id/status - returns workspace status', async () => {
  const { app, service, db } = await setupTestApp();

  const created = await service.createWorkspace({
    name: 'status-ws',
    language: 'python',
    packages: ['numpy']
  });

  const server = app.listen(0);
  const port = server.address().port;
  const url = `http://localhost:${port}/api/workspaces/${created.workspaceId}/status`;

  const res = await fetch(url);
  assert.equal(res.status, 200);
  const data = await res.json();

  assert.equal(data.workspaceId, created.workspaceId);
  assert.equal(data.status, 'queued');
  assert.ok(data.timestamps.createdAt);

  server.close();
  await closeDb(db);
});

test('GET /api/workspaces/:id/status - returns 404 if not found', async () => {
  const { app, db } = await setupTestApp();

  const server = app.listen(0);
  const port = server.address().port;
  const url = `http://localhost:${port}/api/workspaces/non-existent-id/status`;

  const res = await fetch(url);
  assert.equal(res.status, 404);

  server.close();
  await closeDb(db);
});

test('POST /api/webhooks/image-built - rejects unauthorized calls with 401', async () => {
  const { app, db } = await setupTestApp();

  const server = app.listen(0);
  const port = server.address().port;
  const url = `http://localhost:${port}/api/webhooks/image-built`;

  // No auth header
  const res1 = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ workspaceId: 'ws-123', status: 'success' })
  });
  assert.equal(res1.status, 401);

  // User auth header (wrong secret)
  const userToken = signUserToken({ role: 'user' });
  const res2 = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${userToken}`
    },
    body: JSON.stringify({ workspaceId: 'ws-123', status: 'success' })
  });
  assert.equal(res2.status, 401);

  server.close();
  await closeDb(db);
});

test('POST /api/webhooks/image-built - processes callback with valid Image Builder token', async () => {
  const { app, service, db } = await setupTestApp();

  const created = await service.createWorkspace({
    name: 'webhook-ws',
    language: 'nodejs',
    packages: ['express']
  });

  const builderToken = signImageBuilderToken({
    workspaceId: created.workspaceId,
    role: 'image-builder-webhook'
  });

  const server = app.listen(0);
  const port = server.address().port;
  const url = `http://localhost:${port}/api/webhooks/image-built`;

  const res = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${builderToken}`
    },
    body: JSON.stringify({
      workspaceId: created.workspaceId,
      status: 'success',
      imageName: `workspace-${created.workspaceId}`,
      metadata: { builtAt: '2026-07-26T10:00:00Z' }
    })
  });

  assert.equal(res.status, 200);
  const data = await res.json();
  assert.equal(data.status, 'running');

  server.close();
  await closeDb(db);
});
