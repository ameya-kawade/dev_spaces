import test from 'node:test';
import assert from 'node:assert/strict';
import { initDb, closeDb } from '../src/db/db.js';
import { WorkspaceRepository } from '../src/repositories/workspaceRepository.js';

test('WorkspaceRepository - CRUD lifecycle & status transitions', async () => {
  // Use in-memory SQLite for isolated test
  const db = await initDb(':memory:');
  const repo = new WorkspaceRepository(db);

  // 1. Create workspace
  const newWorkspace = await repo.createWorkspace({
    id: 'ws-test-1',
    name: 'test-workspace',
    language: 'nodejs',
    languageVersion: '22',
    packages: ['git', 'curl']
  });

  assert.equal(newWorkspace.id, 'ws-test-1');
  assert.equal(newWorkspace.status, 'queued');
  assert.equal(newWorkspace.stage, 'queued');
  assert.deepEqual(JSON.parse(newWorkspace.packages), ['git', 'curl']);

  // 2. Fetch by ID
  const fetched = await repo.getWorkspaceById('ws-test-1');
  assert.ok(fetched);
  assert.equal(fetched.name, 'test-workspace');

  // 3. Update status to building_image
  const updatedStatus = await repo.updateStatus('ws-test-1', 'building_image', {
    stage: 'building_image'
  });
  assert.equal(updatedStatus.status, 'building_image');
  assert.equal(updatedStatus.stage, 'building_image');

  // 4. Update image metadata (custom_image_built)
  const updatedMeta = await repo.updateImageMetadata('ws-test-1', {
    imageName: 'workspace-ws-test-1',
    metadata: { builtAt: '2026-07-26T10:00:00Z', size: '150MB' }
  });
  assert.equal(updatedMeta.status, 'custom_image_built');
  assert.equal(updatedMeta.image_name, 'workspace-ws-test-1');
  assert.deepEqual(JSON.parse(updatedMeta.image_metadata), { builtAt: '2026-07-26T10:00:00Z', size: '150MB' });

  // 5. Update to allocating_resources then running
  await repo.updateStatus('ws-test-1', 'allocating_resources');
  const runningWs = await repo.updateStatus('ws-test-1', 'running', { completedAt: new Date().toISOString() });
  assert.equal(runningWs.status, 'running');
  assert.ok(runningWs.completed_at);

  // 6. Test failure state
  await repo.createWorkspace({ id: 'ws-fail-2', name: 'failing-ws', language: 'python', packages: [] });
  const failed = await repo.markFailed('ws-fail-2', 'Nix flake syntax error');
  assert.equal(failed.status, 'failed');
  assert.equal(failed.failure_reason, 'Nix flake syntax error');

  await closeDb(db);
});
