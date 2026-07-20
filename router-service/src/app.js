import express from 'express';
import dotenv from 'dotenv';
import { parseHost } from './utils/hostParser.js';
import { getWorkspaceInfo } from './config/redis.js';
import { getBackendUrl, getBackendUrlCustomPort, proxyRequest, proxyUpgrade } from './services/proxy.js';

// Load environment variables
dotenv.config();

const app = express();
const port = process.env.PORT || 8080;
const defaultWorkspacePort = process.env.DEFAULT_WORKSPACE_PORT || 3000;

// HTTP Requests Proxy Handler
app.all('*', async (req, res) => {
  const host = req.headers.host;
  console.log(host);
  // 1. Parse hostname
  let parsed;
  try {
    parsed = parseHost(host, defaultWorkspacePort);
  } catch (err) {
    return res.status(400).send('400 Invalid hostname');
  }

  const { workspace, port: targetPort } = parsed;

  // 2. Fetch workspace routing info from Redis
  let info;
  try {
    info = await getWorkspaceInfo(workspace);
  } catch (err) {
    return res.status(500).send('500 Internal Server Error');
  }

  if (!info) {
    return res.status(404).send('404 Workspace not found');
  }

  // 3. Construct backend Kubernetes service URL
  const target = getBackendUrl(info, Number(defaultWorkspacePort));

  req.headers["x-target-port"] = targetPort;
 
  console.log(workspace, target);

  // 4. Forward HTTP request to backend
  proxyRequest(req, res, target);
});

// Start the server
const server = app.listen(port, () => {
  console.log(`Workspace Routing Service listening on port ${port}`);
});

// WebSocket Upgrade Handler
server.on('upgrade', async (req, socket, head) => {
  const host = req.headers.host;

  // 1. Parse hostname
  let parsed;
  try {
    parsed = parseHost(host, defaultWorkspacePort);
  } catch (err) {
    socket.write('HTTP/1.1 400 Bad Request\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n400 Invalid hostname');
    socket.destroy();
    return;
  }

  const { workspace, port: targetPort } = parsed;

  // 2. Fetch workspace routing info from Redis
  let info;
  try {
    info = await getWorkspaceInfo(workspace);
  } catch (err) {
    socket.write('HTTP/1.1 500 Internal Server Error\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n500 Internal Server Error');
    socket.destroy();
    return;
  }

  if (!info) {
    socket.write('HTTP/1.1 404 Not Found\r\nContent-Type: text/plain\r\nConnection: close\r\n\r\n404 Workspace not found');
    socket.destroy();
    return;
  }

  // 3. Construct backend Kubernetes service URL
  const target = getBackendUrl(info, Number(defaultWorkspacePort));

  req.headers["x-target-port"] = targetPort;

  console.log(workspace, target);
  // 4. Proxy the WebSocket upgrade request
  proxyUpgrade(req, socket, head, target);
});
