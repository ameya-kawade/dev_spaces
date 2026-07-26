import { Queue } from 'bullmq';
import { config } from './src/config.js';
import { redisConnection, defaultJobOptions } from './src/queue.js';
import { logger } from './src/logger.js';

async function main() {
  const queue = new Queue(config.queueName, {
    connection: redisConnection,
    defaultJobOptions,
  });

  const sampleJob = {
    jobId: process.argv[2] || `job-${Date.now()}`,
    imageName: process.argv[3] || 'workspace-node',
    language: 'nodejs',
    languageVersion: '22',
    packages: ['git', 'curl', 'python3']
  };

  logger.info('Producer', `Connecting to Redis at ${config.redis.host}:${config.redis.port}...`);
  logger.info('Producer', `Pushing job to queue "${config.queueName}":`, sampleJob);

  const job = await queue.add('build-image', sampleJob);
  logger.info('Producer', `Job pushed successfully! BullMQ Job ID: ${job.id}`);

  await queue.close();
  logger.info('Producer', 'Closed queue connection cleanly.');
  process.exit(0);
}

main().catch((err) => {
  logger.error('Producer', 'Failed to push job:', err);
  process.exit(1);
});
