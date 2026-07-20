import winston from 'winston';
import fs from 'fs';

const { combine, timestamp, json, colorize, printf, errors } = winston.format;

// Detect if running inside a Kubernetes cluster to automatically set JSON logging by default
const inCluster = process.env.KUBERNETES_SERVICE_HOST || fs.existsSync('/var/run/secrets/kubernetes.io/serviceaccount');
const defaultFormat = inCluster || process.env.NODE_ENV === 'production' ? 'json' : 'simple';
const logFormat = process.env.LOG_FORMAT || defaultFormat;

// Custom console format for local development/non-JSON output
const devFormat = printf(({ level, message, timestamp, stack, service, ...meta }) => {
  const metaString = Object.keys(meta).length ? ` ${JSON.stringify(meta)}` : '';
  const logMessage = stack || message;
  return `[${timestamp}] [${level}] ${logMessage}${metaString}`;
});

// Configure Winston Logger
const logger = winston.createLogger({
  level: process.env.LOG_LEVEL || 'info',
  // Capture stack traces for Errors automatically
  format: combine(
    errors({ stack: true }),
    timestamp({ format: 'YYYY-MM-DDTHH:mm:ss.SSSZ' })
  ),
  defaultMeta: { service: 'workspace-manager' },
  transports: [
    new winston.transports.Console({
      format: logFormat === 'json'
        ? json()
        : combine(colorize(), devFormat)
    })
  ]
});

export default logger;
