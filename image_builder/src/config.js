import dotenv from 'dotenv';
import path from 'path';

dotenv.config();

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  redis: {
    host: process.env.REDIS_HOST || '127.0.0.1',
    port: parseInt(process.env.REDIS_PORT || '6379', 10),
    password: process.env.REDIS_PASSWORD || undefined,
    maxRetriesPerRequest: null, // Required by BullMQ
  },
  queueName: process.env.QUEUE_NAME || 'image-build-queue',
  tempDirPrefix: process.env.TEMP_DIR_PREFIX || path.join(process.cwd(), 'tmp', 'build-'),
  nixBin: process.env.NIX_BIN || 'nix',
  workerConcurrency: parseInt(process.env.WORKER_CONCURRENCY || '1', 10),
  dbPath: process.env.DB_PATH || path.join(process.cwd(), 'data', 'devspaces.sqlite'),
  webhookBaseUrl: process.env.WEBHOOK_BASE_URL || process.env.BACKEND_URL || 'http://backend:3000',
  registryUrl: process.env.REGISTRY_URL || 'localhost:5000',
  registryTlsVerify: process.env.REGISTRY_TLS_VERIFY === 'true',
  jwtSecrets: {
    imageBuilder: process.env.IMAGE_BUILDER_JWT_SECRET || 'default-image-builder-secret-key-12345',
    user: process.env.USER_JWT_SECRET || 'default-user-auth-secret-key-67890',
  },
};
