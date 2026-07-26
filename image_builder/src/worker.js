import { Worker, QueueEvents } from 'bullmq';
import { config } from './config.js';
import { redisConnection } from './queue.js';
import { logger } from './logger.js';
import { metrics } from './metrics.js';
import { buildImage, pushImage } from './builder.js';
import { verifyImageBuilderToken } from './security/jwtService.js';

let workerInstance = null;
let queueEventsInstance = null;

/**
 * Worker job processor executing image build and calling back API Server Webhook
 * @param {Object} job BullMQ job object
 * @param {Object} [options] Custom build runner or mock repo for testing
 */
export async function processWorkerJob(job, options = {}) {
  const { buildFn = buildImage, pushFn = pushImage, repo = null } = options;
  const jobData = job.data || {};
  const { workspaceId, webhookUrl, webhookToken } = jobData;

  logger.info('Worker', `Processing job ${job.id} for workspace ${workspaceId}`);
  metrics.jobStarted();

  // 1. Verify that job originated from authentic API Server using shared IMAGE_BUILDER_JWT_SECRET
  if (!webhookToken) {
    throw new Error('Unauthorized: Missing API Server JWT token in job payload');
  }

  try {
    verifyImageBuilderToken(webhookToken);
  } catch (authErr) {
    logger.error('Worker', `Unauthorized job payload for job ${job.id}: ${authErr.message}`);
    throw new Error(`Unauthorized: Invalid API Server JWT token - ${authErr.message}`);
  }

  // 2. Update status to building_image in DB if repo available
  if (repo && workspaceId) {
    try {
      await repo.updateStatus(workspaceId, 'building_image', {
        startedAt: new Date().toISOString()
      });
    } catch (dbErr) {
      logger.warn('Worker', `Failed to update workspace ${workspaceId} status to building_image: ${dbErr.message}`);
    }
  }

  try {
    // 3. Execute Image Build
    const buildResult = await buildFn(jobData);

    // 3.5. Push Image to Registry
    logger.info('Worker', `Pushing built image ${buildResult.imageName} to registry`);
    const registryImageName = await pushFn(buildResult.imageName, buildResult.outputPath);

    metrics.jobCompleted();

    // 4. Clean metadata (Ensure NO outputPath in metadata sent to webhook)
    const cleanMetadata = {
      builtAt: new Date().toISOString(),
      language: jobData.language,
      languageVersion: jobData.languageVersion,
      packages: jobData.packages || []
    };

    // 5. Invoke Backend API Webhook URL if provided
    if (webhookUrl) {
      logger.info('Worker', `Calling Webhook URL for ${workspaceId}: ${webhookUrl}`);

      const webhookPayload = {
        workspaceId: workspaceId || jobData.jobId,
        jobId: job.id,
        status: 'success',
        imageName: registryImageName,
        metadata: cleanMetadata
      };

      await sendWebhookNotification(webhookUrl, webhookToken, webhookPayload);
    }

    return {
      ...buildResult,
      registryImageName
    };
  } catch (err) {
    metrics.jobFailed();
    logger.error('Worker', `Job execution failed for job ID ${job.id}`, err);

    // Notify backend webhook of failure if webhookUrl is present
    if (webhookUrl && webhookToken) {
      try {
        await sendWebhookNotification(webhookUrl, webhookToken, {
          workspaceId: workspaceId || jobData.jobId,
          jobId: job.id,
          status: 'failed',
          error: err.message
        });
      } catch (webhookErr) {
        logger.error('Worker', `Failed to send failure webhook for ${workspaceId}: ${webhookErr.message}`);
      }
    }

    // Rethrow to allow BullMQ retry policy to take effect
    throw err;
  }
}

async function sendWebhookNotification(url, token, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${token}`
    },
    body: JSON.stringify(payload)
  });

  if (!response.ok) {
    const errorText = await response.text();
    throw new Error(`Webhook endpoint returned HTTP status ${response.status}: ${errorText}`);
  }

  return await response.json();
}

export function startWorker(repo = null) {
  if (workerInstance) {
    return workerInstance;
  }

  logger.info('Worker', `Starting BullMQ worker on queue "${config.queueName}"...`);
  metrics.setWorkerStatus('running');

  queueEventsInstance = new QueueEvents(config.queueName, {
    connection: redisConnection
  });

  workerInstance = new Worker(
    config.queueName,
    async (job) => {
      return await processWorkerJob(job, { repo });
    },
    {
      connection: redisConnection,
      concurrency: config.workerConcurrency,
    }
  );

  workerInstance.on('completed', (job) => {
    logger.info('Worker', `BullMQ marked job ${job.id} as completed`);
  });

  workerInstance.on('failed', (job, err) => {
    logger.error('Worker', `BullMQ marked job ${job?.id || 'unknown'} as failed: ${err.message}`);
  });

  workerInstance.on('error', (err) => {
    logger.error('Worker', 'BullMQ Worker internal error:', err);
  });

  return workerInstance;
}

export async function stopWorker() {
  if (workerInstance) {
    logger.info('Worker', 'Stopping BullMQ worker...');
    await workerInstance.close();
    workerInstance = null;
  }
  if (queueEventsInstance) {
    await queueEventsInstance.close();
    queueEventsInstance = null;
  }
  metrics.setWorkerStatus('stopped');
}
