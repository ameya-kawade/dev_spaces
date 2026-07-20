/**
 * Parses and validates the request hostname.
 * Supports:
 * - <workspace>.workspace (defaults to defaultPort)
 * - workspace
 * - <port>.<workspace>.workspace
 *
 * @param {string} hostname - The hostname to parse (e.g. "alice.workspace" or "5173.alice.workspace")
 * @param {number} defaultPort - The default port to use if not specified
 * @returns {{ workspace: string, port: number }}
 * @throws {Error} If the hostname is invalid
 */
export function parseHost(hostname, defaultPort = 3000) {
  if (!hostname) {
    throw new Error('Invalid hostname');
  }

  // Remove port if request hostname includes port (e.g., alice.workspace:8080)
  const [host] = hostname.split(':');
  const parts = host.split('.');

  if (parts.length === 1) {
    const [workspace] = parts;
    if (workspace !== 'workspace') {
      throw new Error('Invalid hostname');
    }
    return {
      workspace,
      port: Number(defaultPort)
    };
  } else if (parts.length === 2) {
    const [workspace, domain] = parts;
    if (domain !== 'workspace') {
      throw new Error('Invalid hostname');
    }
    // Workspace must be a valid DNS label (alphanumeric and hyphens, no leading/trailing hyphens)
    if (!/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(workspace)) {
      throw new Error('Invalid hostname');
    }
    return {
      workspace,
      port: Number(defaultPort)
    };
  } else if (parts.length === 3) {
    const [portStr, workspace, domain] = parts;
    if (domain !== 'workspace') {
      throw new Error('Invalid hostname');
    }
    const port = Number(portStr);
    if (isNaN(port) || port <= 0 || port > 65535 || !/^\d+$/.test(portStr)) {
      throw new Error('Invalid hostname');
    }
    if (!/^[a-zA-Z0-9]([a-zA-Z0-9-]*[a-zA-Z0-9])?$/.test(workspace)) {
      throw new Error('Invalid hostname');
    }
    return {
      workspace,
      port
    };
  }

  throw new Error('Invalid hostname');
}
