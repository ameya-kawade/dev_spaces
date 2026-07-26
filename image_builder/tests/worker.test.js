import test from 'node:test';
import assert from 'node:assert/strict';
import http from 'http';
import { processWorkerJob } from '../src/worker.js';
import { signImageBuilderToken, signUserToken } from '../src/security/jwtService.js';

test('processWorkerJob - rejects job with invalid or missing API Server token', async () => {
  const jobWithoutToken = {
    id: 'job-1',
    data: { workspaceId: 'ws-123' }
  };

  await assert.rejects(async () => {
    await processWorkerJob(jobWithoutToken, { mockBuild: true });
  }, /Unauthorized/i);

  const jobWithWrongToken = {
    id: 'job-2',
    data: {
      workspaceId: 'ws-123',
      webhookToken: signUserToken({ role: 'user' }) // Wrong secret
    }
  };

  await assert.rejects(async () => {
    await processWorkerJob(jobWithWrongToken, { mockBuild: true });
  }, /Unauthorized/i);
});

test('processWorkerJob - builds image and posts webhook callback with Bearer token & clean metadata', async () => {
  const workspaceId = 'ws-worker-test';
  let receivedWebhook = null;
  let receivedAuthHeader = null;

  // Set up local test webhook server
  const server = http.createServer((req, res) => {
    receivedAuthHeader = req.headers['authorization'];
    let body = '';
    req.on('data', chunk => body += chunk);
    req.on('end', () => {
      receivedWebhook = JSON.parse(body);
      res.writeHead(200, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ status: 'running' }));
    });
  });

  await new Promise(resolve => server.listen(0, resolve));
  const port = server.address().port;
  const webhookUrl = `http://localhost:${port}/api/webhooks/image-built`;

  const validToken = signImageBuilderToken({
    workspaceId,
    role: 'image-builder'
  });

  const job = {
    id: workspaceId,
    data: {
      jobId: workspaceId,
      workspaceId,
      imageName: `workspace-${workspaceId}`,
      language: 'nodejs',
      packages: ['git'],
      webhookUrl,
      webhookToken: validToken
    }
  };

  // Run worker processing with mocked build executor
  const mockBuildFn = async (data) => ({
    success: true,
    jobId: data.jobId,
    imageName: data.imageName,
    outputPath: '/app/output/test.tar.gz' // Should be omitted from metadata sent to webhook
  });

  const mockPushFn = async (imageName, outputPath) => {
    return `localhost:5000/${imageName}:latest`;
  };

  const result = await processWorkerJob(job, { buildFn: mockBuildFn, pushFn: mockPushFn });
  assert.ok(result.success);

  // Assert Webhook invocation details
  assert.ok(receivedAuthHeader);
  assert.equal(receivedAuthHeader, `Bearer ${validToken}`);

  assert.ok(receivedWebhook);
  assert.equal(receivedWebhook.workspaceId, workspaceId);
  assert.equal(receivedWebhook.status, 'success');
  assert.equal(receivedWebhook.imageName, `localhost:5000/workspace-${workspaceId}:latest`);
  assert.ok(!receivedWebhook.metadata.outputPath); // Ensure outputPath was stripped from metadata!

  server.close();
});
