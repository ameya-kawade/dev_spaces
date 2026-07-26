import { Queue } from 'bullmq';
import { config } from './config.js';
import { logger } from './logger.js';

export const redisConnection = {
  host: config.redis.host,
  port: config.redis.port,
  password: config.redis.password,
  maxRetriesPerRequest: config.redis.maxRetriesPerRequest,
  enableOfflineQueue: false,
  retryStrategy: (times) => {
    // In test environment, stop retrying connection if Redis is not running
    if (process.env.NODE_ENV === 'test' || process.env.SILENCE_REDIS_ERRORS) {
      return null;
    }
    return Math.min(times * 500, 5000);
  }
};

export const defaultJobOptions = {
  attempts: 3,
  backoff: {
    type: 'exponential',
    delay: 5000,
  },
  removeOnComplete: {
    age: 3600, // keep completed jobs for 1 hour
    count: 100,
  },
  removeOnFail: {
    age: 86400, // keep failed jobs for 24 hours
    count: 500,
  },
};

export const buildQueue = new Queue(config.queueName, {
  connection: redisConnection,
  defaultJobOptions,
});

buildQueue.on('error', (err) => {
  if (process.env.NODE_ENV !== 'test' && !process.env.SILENCE_REDIS_ERRORS) {
    logger.error('Queue', 'BullMQ Queue encountered an error:', err);
  }
});

export async function closeQueue() {
  try {
    await buildQueue.close();
  } catch (_) {}
}
