import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, closeDb } from '../src/db/db.js';
import { WorkspaceRepository } from '../src/repositories/workspaceRepository.js';
import { WorkspaceService } from '../src/services/workspaceService.js';
import { verifyImageBuilderToken } from '../src/security/jwtService.js';

test('WorkspaceService - createWorkspace enqueues job and creates DB record', async () => {
  const db = await initDb(':memory:');
  const repo = new WorkspaceRepository(db);

  let queuedJob = null;
  const mockQueue = {
    async add(name, data) {
      queuedJob = { name, data };
      return { id: 'job-1' };
    }
  };

  const service = new WorkspaceService({ repo, queue: mockQueue });

  const result = await service.createWorkspace({
    name: 'my-custom-ws',
    language: 'nodejs',
    languageVersion: '22',
    packages: ['git', 'curl']
  });

  assert.ok(result.workspaceId);
  assert.equal(result.status, 'queued');

  // Verify DB record
  const dbRecord = await repo.getWorkspaceById(result.workspaceId);
  assert.ok(dbRecord);
  assert.equal(dbRecord.name, 'my-custom-ws');

  // Verify queued job data
  assert.ok(queuedJob);
  assert.equal(queuedJob.data.workspaceId, result.workspaceId);
  assert.equal(queuedJob.data.imageName, `workspace-${result.workspaceId}`);
  assert.ok(queuedJob.data.webhookUrl.includes('/api/webhooks/image-built'));
  assert.ok(queuedJob.data.webhookToken);

  // Verify JWT token is signed with Image Builder secret
  const decodedToken = verifyImageBuilderToken(queuedJob.data.webhookToken);
  assert.equal(decodedToken.workspaceId, result.workspaceId);
  assert.equal(decodedToken.iss, 'devspaces');

  await closeDb(db);
});

test('WorkspaceService - handleImageBuiltWebhook updates status and allocates resources', async () => {
  const db = await initDb(':memory:');
  const repo = new WorkspaceRepository(db);
  const service = new WorkspaceService({ repo, queue: { add: async () => {} } });

  // 1. Create initial workspace
  const created = await service.createWorkspace({
    name: 'test-webhook-ws',
    language: 'python',
    packages: ['pip']
  });

  // 2. Simulate webhook call from Image Builder Worker (metadata has NO outputPath)
  const webhookPayload = {
    workspaceId: created.workspaceId,
    status: 'success',
    imageName: `workspace-${created.workspaceId}`,
    metadata: {
      builtAt: '2026-07-26T10:00:00Z',
      language: 'python',
      packages: ['pip']
    }
  };

  const finalStatus = await service.handleImageBuiltWebhook(webhookPayload);
  assert.equal(finalStatus.status, 'running');
  assert.equal(finalStatus.image_name, `workspace-${created.workspaceId}`);

  // Confirm DB record
  const dbRecord = await repo.getWorkspaceById(created.workspaceId);
  assert.equal(dbRecord.status, 'running');
  assert.equal(dbRecord.image_name, `workspace-${created.workspaceId}`);
  assert.ok(!JSON.parse(dbRecord.image_metadata).outputPath); // Ensure no outputPath in metadata

  await closeDb(db);
});

test('WorkspaceService - handleImageBuiltWebhook handles build failure', async () => {
  const db = await initDb(':memory:');
  const repo = new WorkspaceRepository(db);
  const service = new WorkspaceService({ repo, queue: { add: async () => {} } });

  const created = await service.createWorkspace({
    name: 'failing-webhook-ws',
    language: 'rust',
    packages: ['cargo']
  });

  const webhookPayload = {
    workspaceId: created.workspaceId,
    status: 'failed',
    error: 'Build timeout'
  };

  const failedStatus = await service.handleImageBuiltWebhook(webhookPayload);
  assert.equal(failedStatus.status, 'failed');
  assert.equal(failedStatus.failure_reason, 'Build timeout');

  await closeDb(db);
});
