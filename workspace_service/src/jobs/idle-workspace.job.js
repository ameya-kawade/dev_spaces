import cron from 'node-cron';
import { redisClient } from '../config/redis.js';
import { suspendWorkspace } from '../services/workspace.service.js';
import logger from '../utils/logger.js';

let isChecking = false;

/**
 * Scans Redis for active workspaces, queries their proxy sidecars for activity,
 * and suspends any that have been idle past the configured limit.
 */
export async function checkIdleWorkspaces() {
  if (isChecking) {
    logger.info('Cron: Idle workspace check is already in progress. Skipping execution.');
    return;
  }

  isChecking = true;
  logger.info('Cron: Executing idle workspace check...');

  try {
    const keys = [];
    // Use Redis SCAN instead of KEYS to avoid blocking
    for await (const key of redisClient.scanIterator({ MATCH: 'workspace:*' })) {
      keys.push(key);
    }

    logger.info(`Cron: Found ${keys.length} active workspaces in Redis to check.`, { count: keys.length });

    for (const key of keys) {
      // Extract workspaceName: "workspace:my-workspace" -> "my-workspace"
      const workspaceName = key.substring('workspace:'.length);

      try {
        const rawMeta = await redisClient.get(key);
        if (!rawMeta) {
          logger.warn(`Cron: Redis key "${key}" vanished before get.`, { key });
          continue;
        }

        const { service, namespace } = JSON.parse(rawMeta);
        if (!service || !namespace) {
          logger.error(`Cron: Invalid metadata format for key "${key}"`, { key, rawMeta });
          continue;
        }

        // Construct internal service URL
        const url = `http://${service}.${namespace}:3000/lastactivity`;

        // Check last activity using HTTP fetch with a timeout
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 5000); // 5-second timeout

        try {
          logger.debug(`Cron: Querying last activity for workspace "${workspaceName}" at ${url}`, { workspaceName, url });
          const res = await fetch(url, { signal: controller.signal });
          clearTimeout(timeoutId);

          if (!res.ok) {
            throw new Error(`HTTP Error Status: ${res.status}`);
          }

          const body = await res.json();
          const lastActivityTimestamp = body.lastActivityTimestamp;

          if (typeof lastActivityTimestamp !== 'number') {
            throw new Error('Response body did not contain numeric "lastActivityTimestamp"');
          }

          const idleTimeoutMinutes = parseInt(process.env.WORKSPACE_IDLE_TIMEOUT_MINUTES, 10) || 20;
          const idleTimeoutMs = idleTimeoutMinutes * 60 * 1000;
          const idleDurationMs = Date.now() - lastActivityTimestamp;
          const idleMinutes = Math.round(idleDurationMs / 1000 / 60);

          logger.info(`Cron: Workspace "${workspaceName}" status check`, {
            workspaceName,
            idleMinutes,
            idleTimeoutMinutes,
            lastActivityTimestamp
          });

          if (idleDurationMs > idleTimeoutMs) {
            logger.info(`Cron: Workspace "${workspaceName}" exceeded idle threshold. Suspending workspace...`, { workspaceName, idleMinutes, idleTimeoutMinutes });
            await suspendWorkspace(workspaceName);
          }
        } catch (fetchErr) {
          clearTimeout(timeoutId);
          logger.error(`Cron: Failed to query /lastactivity for workspace "${workspaceName}"`, { workspaceName, url, error: fetchErr.message });
          // Skip suspension on HTTP failure or timeout as per instructions
        }
      } catch (keyErr) {
        logger.error(`Cron: Error processing key "${key}"`, { key, error: keyErr.message });
      }
    }
  } catch (err) {
    logger.error('Cron: Error scanning Redis keys', { error: err.message });
  } finally {
    isChecking = false;
    logger.info('Cron: Finished idle workspace check.');
  }
}

/**
 * Initializes and schedules the cron job
 */
export function startIdleWorkspaceJob() {
  const cronSchedule = process.env.IDLE_CHECK_CRON || '*/5 * * * *';
  logger.info(`Cron: Scheduling idle workspace checks with schedule: "${cronSchedule}"`, { cronSchedule });

  cron.schedule(cronSchedule, async () => {
    await checkIdleWorkspaces();
  });
}
