import Redis from 'ioredis';

const redisUrl = process.env.REDIS_URL || 'redis://localhost:6379';

// const redis = new Redis(redisUrl);
const redis = new Redis({
  host: "redis",
  port: 6379,
  family: 4
});

redis.on('error', (err) => {
  console.error('Redis connection error:', err);
});

/**
 * Fetches workspace service mapping details from Redis.
 *
 * Example key: `workspace:alice`
 * Example value: `{"service": "workspace-alice", "namespace": "workspaces"}`
 *
 * @param {string} workspace - Name of the workspace
 * @returns {Promise<{ service: string, namespace: string }|null>}
 */
export async function getWorkspaceInfo(workspace) {
  try {
    const val = await redis.get(`workspace:${workspace}`);
    if (!val) {
      return null;
    }
    return JSON.parse(val);
  } catch (err) {
    console.error(`Error querying Redis for workspace:${workspace}:`, err);
    return null;
  }
}

export default redis;
