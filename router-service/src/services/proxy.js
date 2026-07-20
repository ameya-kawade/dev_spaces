import httpProxy from 'http-proxy';

// Create the proxy server instance
const proxy = httpProxy.createProxyServer({});

// Handle proxy error events (e.g. backend offline / ECONNREFUSED) to prevent server crashes
proxy.on('error', (err, req, res) => {
  console.error('Proxy connection error:', err.message);

  // Check if res is a normal HTTP response object
  if (res && typeof res.writeHead === 'function') {
    if (!res.headersSent) {
      res.writeHead(502, { 'Content-Type': 'text/plain' });
    }
    res.end('502 Bad Gateway');
  } else if (res && typeof res.destroy === 'function') {
    // If res is a socket (for WebSocket proxying)
    res.destroy();
  }
});

/**
 * Constructs the backend Kubernetes service URL.
 * Format: http://<service>.<namespace>.svc.cluster.local:<port>
 *
 * @param {{ service: string, namespace: string }} info - Workspace info from Redis
 * @param {number} port - Target port
 * @returns {string} The constructed backend URL
 */
export function getBackendUrl(info, port) {
  return `http://${info.service}.${info.namespace}:${port}`;
}

export function getBackendUrlCustomPort(info, port) {
  return `http://${port}.${info.service}.${info.namespace}`;
}

/**
 * Proxies an HTTP request.
 *
 * @param {import('express').Request} req
 * @param {import('express').Response} res
 * @param {string} target - The backend URL target
 */
export function proxyRequest(req, res, target) {
  proxy.web(req, res, { target });
}

/**
 * Proxies a WebSocket upgrade request.
 *
 * @param {import('http').IncomingMessage} req
 * @param {import('socket.io').Socket | import('net').Socket} socket
 * @param {Buffer} head
 * @param {string} target - The backend URL target
 */
export function proxyUpgrade(req, socket, head, target) {
  proxy.ws(req, socket, head, { target });
}
