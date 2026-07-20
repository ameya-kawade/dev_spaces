import express from 'express';
import dotenv from 'dotenv';
import workspaceRoutes from './routes/workspace.routes.js';
import { startIdleWorkspaceJob } from './jobs/idle-workspace.job.js';
import { redisClient } from './config/redis.js';
import { db } from './db/database.js';
import logger from './utils/logger.js';

// Load environment variables
dotenv.config();

const app = express();
const port = process.env.PORT || 3000;

// Middleware
app.use(express.json());

// Structured HTTP Request Logging Middleware
app.use((req, res, next) => {
  const start = Date.now();
  
  res.on('finish', () => {
    const duration = Date.now() - start;
    const { method, originalUrl, ip } = req;
    const { statusCode } = res;
    
    // Extract contextual metadata if available
    const username = req.body?.username || req.query?.username || req.headers['x-username'];
    const workspaceName = req.params?.workspaceName || req.body?.workspaceName;
    
    const meta = {
      method,
      url: originalUrl,
      statusCode,
      durationMs: duration,
      ip,
      ...(username && { username }),
      ...(workspaceName && { workspaceName })
    };
    
    const logMsg = `HTTP ${method} ${originalUrl} ${statusCode} - ${duration}ms`;
    
    if (statusCode >= 500) {
      logger.error(logMsg, meta);
    } else if (statusCode >= 400) {
      logger.warn(logMsg, meta);
    } else {
      logger.info(logMsg, meta);
    }
  });
  
  next();
});

// Register Workspace Routes
app.use(workspaceRoutes);

// 404 Route handler
app.use((req, res) => {
  res.status(404).json({
    success: false,
    error: 'Endpoint not found'
  });
});

// Centralized Error Handling Middleware
app.use((err, req, res, next) => {
  const statusCode = err.statusCode || 500;
  const message = err.message || 'Internal Server Error';
  
  const meta = {
    method: req.method,
    url: req.originalUrl,
    statusCode,
    error: message,
    stack: err.stack
  };
  
  logger.error(`[Error Handler] HTTP ${req.method} ${req.originalUrl} failed with ${statusCode}: ${message}`, meta);
  
  res.status(statusCode).json({
    success: false,
    error: message
  });
});

// Start idle workspace checker cron job
startIdleWorkspaceJob();

// Start HTTP server
const server = app.listen(port, () => {
  logger.info(`Workspace Manager Service successfully started and listening on port ${port}`, { port });
});

// Graceful shutdown logic
async function gracefulShutdown(signal) {
  logger.info(`Received ${signal}. Initiating graceful shutdown...`, { signal });
  
  server.close(async () => {
    logger.info('HTTP server closed.');
    
    // Close Redis connection
    try {
      if (redisClient.isOpen) {
        await redisClient.quit();
        logger.info('Redis client connection closed.');
      }
    } catch (err) {
      logger.error('Error shutting down Redis client', { error: err.message });
    }
    
    // Close SQLite connection
    db.close((err) => {
      if (err) {
        logger.error('Error shutting down SQLite database connection', { error: err.message });
      } else {
        logger.info('SQLite database connection closed.');
      }
      process.exit(0);
    });
  });
  
  // Force exit after 10s if graceful shutdown hangs
  setTimeout(() => {
    logger.error('Forced shutdown due to timeout');
    process.exit(1);
  }, 10000);
}

process.on('SIGTERM', () => gracefulShutdown('SIGTERM'));
process.on('SIGINT', () => gracefulShutdown('SIGINT'));
