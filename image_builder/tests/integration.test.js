import test from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { initDb, closeDb } from '../src/db/db.js';
import { WorkspaceRepository } from '../src/repositories/workspaceRepository.js';
import { WorkspaceService } from '../src/services/workspaceService.js';
import { createWorkspaceRouter } from '../src/controllers/workspaceController.js';
import { processWorkerJob } from '../src/worker.js';

test('End-to-End Workspace Creation Workflow Integration Test', async () => {
  // 1. Setup in-memory SQLite DB, Repo, and Express App
  const db = await initDb(':memory:');
  const repo = new WorkspaceRepository(db);

  let queuedJobs = [];
  const mockQueue = {
    async add(name, data) {
      queuedJobs.push({ id: data.workspaceId, data });
      return { id: data.workspaceId };
    }
  };

  const service = new WorkspaceService({ repo, queue: mockQueue });

  const app = express();
  app.use(express.json());
  app.use('/api', createWorkspaceRouter(service));

  const server = app.listen(0);
  const port = server.address().port;
  const baseUrl = `http://localhost:${port}`;

  // Override config webhookBaseUrl for integration test server
  const mockWebhookUrl = `${baseUrl}/api/webhooks/image-built`;

  // 2. Client sends POST /api/workspaces
  const postRes = await fetch(`${baseUrl}/api/workspaces`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: 'e2e-production-workspace',
      language: 'nodejs',
      languageVersion: '22',
      packages: ['git', 'curl', 'htop']
    })
  });

  assert.equal(postRes.status, 201);
  const createResult = await postRes.json();
  const workspaceId = createResult.workspaceId;

  assert.ok(workspaceId);
  assert.equal(createResult.status, 'queued');

  // Verify initial status via GET endpoint
  const statusRes1 = await fetch(`${baseUrl}/api/workspaces/${workspaceId}/status`);
  assert.equal(statusRes1.status, 200);
  const statusData1 = await statusRes1.json();
  assert.equal(statusData1.status, 'queued');
  assert.equal(statusData1.stage, 'queued');

  // 3. Worker consumes job from queue
  assert.equal(queuedJobs.length, 1);
  const jobToProcess = queuedJobs[0];
  // Point webhookUrl to active test server endpoint
  jobToProcess.data.webhookUrl = mockWebhookUrl;

  const mockBuildFn = async (data) => ({
    success: true,
    jobId: data.jobId,
    imageName: data.imageName,
    outputPath: '/app/output/e2e-image.tar.gz'
  });

  const mockPushFn = async (imageName, outputPath) => {
    return `localhost:5000/${imageName}:latest`;
  };

  // Process job through Worker logic (validates API server JWT, builds image, posts to webhook)
  const workerResult = await processWorkerJob(jobToProcess, {
    buildFn: mockBuildFn,
    pushFn: mockPushFn,
    repo
  });
  assert.ok(workerResult.success);

  // 4. Poll GET status endpoint after worker completed build & webhook execution
  const statusRes2 = await fetch(`${baseUrl}/api/workspaces/${workspaceId}/status`);
  assert.equal(statusRes2.status, 200);
  const statusData2 = await statusRes2.json();

  // Verify status transitions completed: custom_image_built -> allocating_resources -> running
  assert.equal(statusData2.status, 'running');
  assert.equal(statusData2.imageName, `localhost:5000/workspace-${workspaceId}:latest`);
  assert.deepEqual(statusData2.packages, ['git', 'curl', 'htop']);

  // Verify clean metadata (NO outputPath present)
  assert.ok(statusData2.metadata);
  assert.equal(statusData2.metadata.language, 'nodejs');
  assert.equal(statusData2.metadata.languageVersion, '22');
  assert.ok(!statusData2.metadata.outputPath);

  // Timestamps validation
  assert.ok(statusData2.timestamps.createdAt);
  assert.ok(statusData2.timestamps.startedAt);
  assert.ok(statusData2.timestamps.completedAt);

  server.close();
  await closeDb(db);
});
