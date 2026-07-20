const http = require('http');
const httpProxy = require('http-proxy');

// Configuration
const PROXY_PORT = process.env.PORT || 8080;
const DEFAULT_TARGET_PORT = 3000; // Default port where openvscode-server runs
const LOCALHOST = 'http://127.0.0.1';

// Create the reverse proxy instance
const proxy = httpProxy.createProxyServer({
  ws: true, // Enable WebSocket proxying
  changeOrigin: true,
  xfwd: true // Add X-Forwarded-* headers
});

// Track last activity timestamp (initialized to current time)
let lastActivityTimestamp = Date.now();

// Track data on proxy socket (backend to frontend)
proxy.on('open', (proxySocket) => {
  proxySocket.on('data', () => {
    lastActivityTimestamp = Date.now();
  });
});

/**
 * Determines the target URL based on the injected header or Host header.
 * @param {object} headers - The headers object from the request
 * @returns {string} The target localhost URL
 */
function getTargetUrl(headers) {
  // 1. PRIMARY ROUTING: Check for the custom header from the Central Router
  const headerPort = headers['x-target-port'];
  
  if (headerPort) {
    const extractedPort = parseInt(headerPort, 10);
    // Validate that the extracted number is a valid port range
    if (extractedPort > 0 && extractedPort <= 65535) {
      console.log(`${LOCALHOST}:${extractedPort}`);
      return `${LOCALHOST}:${extractedPort}`;
    }
  }

  // 2. FALLBACK ROUTING: Check Host header (useful for local testing)
  const hostHeader = headers.host;
  if (hostHeader) {
    // Remove any port attached to the host header itself
    const cleanHost = hostHeader.split(':')[0];
    
    // Regex to check if the hostname starts with a port number followed by a dot
    const portMatch = cleanHost.match(/^(\d+)\.(.+)$/);
    if (portMatch) {
      const extractedPort = parseInt(portMatch[1], 10);
      if (extractedPort > 0 && extractedPort <= 65535) {
        console.log(`${LOCALHOST}:${extractedPort}`);
        return `${LOCALHOST}:${extractedPort}`;
      }
    }
  }

  // 3. DEFAULT: Fallback to openvscode-server
  console.log(`${LOCALHOST}:${DEFAULT_TARGET_PORT}`);
  return `${LOCALHOST}:${DEFAULT_TARGET_PORT}`;
}

// Handle proxy errors gracefully so the sidecar doesn't crash
proxy.on('error', (err, req, res) => {
  console.error(`[Proxy Error] ${err.message} on request to ${req.url}`);
  
  // If res is a standard HTTP response object, send a 502 Bad Gateway
  if (res && typeof res.writeHead === 'function') {
    res.writeHead(502, { 'Content-Type': 'text/plain' });
    res.end('502 Bad Gateway: Unable to reach the target service on localhost.');
  }
});

// Create the main HTTP server
const server = http.createServer((req, res) => {
  // Expose /lastactivity route
  if (req.url === '/lastactivity' && (req.method === 'GET' || req.method === 'HEAD')) {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ lastActivityTimestamp }));
    return;
  }

  // Pass the entire headers object instead of just the host string
  const target = getTargetUrl(req.headers);
  
  // Log routing for debugging (optional)
  const requestedPort = req.headers['x-target-port'] || 'default(3000)';
  console.log(`[HTTP] Routing port request [${requestedPort}] for ${req.url} -> ${target}`);
  
  proxy.web(req, res, { target });
});

// Handle WebSocket Upgrades (Critical for OpenVSCode Server & Hot-Reload dev servers)
server.on('upgrade', (req, socket, head) => {
  lastActivityTimestamp = Date.now();

  // Listen for data from client to server
  socket.on('data', () => {
    lastActivityTimestamp = Date.now();
  });

  // Pass the entire headers object
  const target = getTargetUrl(req.headers);
  
  // Log WS routing for debugging (optional)
  const requestedPort = req.headers['x-target-port'] || 'default(3000)';
  console.log(`[WS] Upgrading port request [${requestedPort}] for ${req.url} -> ${target}`);
  
  proxy.ws(req, socket, head, { target });
});

// Start listening
server.listen(PROXY_PORT, () => {
  console.log(`🚀 Sidecar proxy listening on port ${PROXY_PORT}`);
  console.log(`➡️  Default routing: localhost:${DEFAULT_TARGET_PORT} (openvscode-server)`);
  console.log(`➡️  Header routing:  x-target-port header -> localhost:<port>`);
});