import express from 'express';
import { config } from './config.js';
import { logger } from './logger.js';
import { metrics } from './metrics.js';
import { initDb, closeDb } from './db/db.js';
import { WorkspaceRepository } from './repositories/workspaceRepository.js';
import { WorkspaceService } from './services/workspaceService.js';
import { createWorkspaceRouter } from './controllers/workspaceController.js';
import { startWorker, stopWorker } from './worker.js';

const app = express();
app.use(express.json());

// Initialize DB and Workspace Service
let workspaceService = null;

async function bootstrap() {
  try {
    const db = await initDb();
    const repo = new WorkspaceRepository(db);
    workspaceService = new WorkspaceService({ repo });

    app.use('/api', createWorkspaceRouter(workspaceService));

    /**
     * GET /health
     * Returns health status of the service
     */
    app.get('/health', (req, res) => {
      res.json({
        status: 'ok',
        timestamp: new Date().toISOString()
      });
    });

    /**
     * GET /metrics
     * Returns real-time worker metrics
     */
    app.get('/metrics', (req, res) => {
      res.json(metrics.getSnapshot());
    });

    // Start Express server
    const server = app.listen(config.port, () => {
      logger.info('Server', `Express server listening on port ${config.port}`);
      // If run in unified container or worker role, start BullMQ worker
      if (process.env.START_WORKER !== 'false') {
        startWorker(repo);
      }
    });

    // Graceful shutdown
    async function gracefulShutdown(signal) {
      logger.info('Server', `Received ${signal}, shutting down gracefully...`);
      server.close(async () => {
        logger.info('Server', 'Express server closed');
        await stopWorker();
        await closeDb(db);
        process.exit(0);
      });
    }

    process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
    process.on('SIGINT', () => gracefulShutdown('SIGINT'));
  } catch (err) {
    logger.error('Server', 'Failed to bootstrap application:', err);
    process.exit(1);
  }
}

// Bootstrap if executed directly
if (process.env.NODE_ENV !== 'test') {
  bootstrap();
}

export default app;
