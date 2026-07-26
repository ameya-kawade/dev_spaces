import { config } from './config.js';
import { logger } from './logger.js';
import { initDb } from './db/db.js';
import { WorkspaceRepository } from './repositories/workspaceRepository.js';
import { startWorker, stopWorker } from './worker.js';

async function start() {
  logger.info('StandaloneWorker', 'Initializing standalone Image Builder Worker...');
  let repo = null;
  try {
    const db = await initDb();
    repo = new WorkspaceRepository(db);
  } catch (err) {
    logger.warn('StandaloneWorker', `Could not initialize shared DB connection (continuing with API Webhook only mode): ${err.message}`);
  }

  startWorker(repo);
  logger.info('StandaloneWorker', `Worker listening for BullMQ jobs on queue "${config.queueName}"...`);
}

async function shutdown(signal) {
  logger.info('StandaloneWorker', `Received ${signal}, shutting down worker...`);
  await stopWorker();
  process.exit(0);
}

process.on('SIGTERM', () => shutdown('SIGTERM'));
process.on('SIGINT', () => shutdown('SIGINT'));

start();
