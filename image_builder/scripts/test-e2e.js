import fs from 'fs/promises';
import path from 'path';

const BACKEND_URL = process.env.BACKEND_URL || 'http://localhost:3000';
const POLL_INTERVAL = 3000; // 3 seconds
const MAX_ATTEMPTS = 60; // 3 minutes total

async function runTest() {
  console.log('🚀 Starting End-to-End Workflow Integration Test...');
  console.log(`🔗 Backend URL: ${BACKEND_URL}`);

  // 1. Send workspace creation request
  const payload = {
    name: 'prod-test-workspace',
    language: 'nodejs',
    languageVersion: '22',
    packages: ['git', 'curl']
  };

  const response = await fetch(`${BACKEND_URL}/api/workspaces`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errText = await response.text();
    throw new Error(`Failed to create workspace: HTTP ${response.status} - ${errText}`);
  }

  const { workspaceId, status } = await response.json();
  console.log(`✅ Workspace creation request submitted. ID: ${workspaceId}, Status: ${status}`);

  // 2. Poll Status API until complete or failed
  let attempts = 0;
  let currentStatus = status;

  while (attempts < MAX_ATTEMPTS) {
    attempts++;
    console.log(`⏳ Polling status... Attempt ${attempts}/${MAX_ATTEMPTS}`);

    const statusRes = await fetch(`${BACKEND_URL}/api/workspaces/${workspaceId}/status`);
    if (!statusRes.ok) {
      console.error(`⚠️ Status check failed: HTTP ${statusRes.status}`);
      await new Promise(r => setTimeout(r, POLL_INTERVAL));
      continue;
    }

    const data = await statusRes.json();
    currentStatus = data.status;
    console.log(`📊 Current Status: "${currentStatus}" (Stage: "${data.stage}")`);

    if (currentStatus === 'running') {
      console.log('🎉 Workspace is running!');
      break;
    }

    if (currentStatus === 'failed') {
      throw new Error(`❌ Workspace creation failed: ${data.failureReason}`);
    }

    await new Promise(r => setTimeout(r, POLL_INTERVAL));
  }

  if (currentStatus !== 'running') {
    throw new Error('❌ Test timed out before workspace reached "running" status.');
  }

  // 3. Verify built OCI image tarball exists in output directory
  console.log('🔍 Checking if OCI image tarball was generated in the output directory...');
  const expectedImageFile = `workspace-${workspaceId}-${workspaceId}.tar.gz`;
  const outputFilePath = path.join(process.cwd(), 'output', expectedImageFile);

  try {
    const stats = await fs.stat(outputFilePath);
    console.log(`⭐ Success! Built OCI image found: ${expectedImageFile} (${(stats.size / 1024 / 1024).toFixed(2)} MB)`);
    console.log('🏆 E2E Workflow Test Passed Successfully!');
  } catch (err) {
    throw new Error(`❌ OCI image tarball was not found at ${outputFilePath}: ${err.message}`);
  }
}

runTest().catch(err => {
  console.error(err.message);
  process.exit(1);
});
