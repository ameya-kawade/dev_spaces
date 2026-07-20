import { createClient } from 'redis';
import logger from '../utils/logger.js';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';
logger.info(`Connecting to Redis at: ${redisUrl}`);

const redisClient = createClient({
  url: redisUrl
});

redisClient.on('error', (err) => {
  logger.error('Redis Client Error', { err });
});

redisClient.on('connect', () => {
  logger.info('Redis client successfully connected');
});

// Immediately connect to Redis
await redisClient.connect();

export { redisClient };
