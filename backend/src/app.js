import express from 'express';
import cors from 'cors';
import dotenv from 'dotenv';
import logger from './utils/logger.js';

// Route imports
import authRoutes from './routes/auth.js';
import packageRoutes from './routes/packages.js';
import templateRoutes from './routes/templates.js';
import yamlRoutes from './routes/yaml.js';
import workspaceRoutes from './routes/workspaces.js';
import planRoutes from './routes/plans.js';

dotenv.config();

const app = express();
const port = process.env.PORT || 4000;

// Enable CORS for frontend requests
app.use(cors({
  origin: '*', // In development allow all; can be configured in production
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization', 'x-username']
}));

app.use(express.json());

// Request logger middleware
app.use((req, res, next) => {
  const start = Date.now();
  res.on('finish', () => {
    const duration = Date.now() - start;
    logger.info(`HTTP ${req.method} ${req.originalUrl} ${res.statusCode} - ${duration}ms`, {
      method: req.method,
      url: req.originalUrl,
      statusCode: res.statusCode,
      durationMs: duration,
      ip: req.ip
    });
  });
  next();
});

// Health check endpoint
app.get('/health', (req, res) => {
  res.json({ status: 'healthy', timestamp: new Date().toISOString() });
});

// API Routes mounting
app.use('/api/auth', authRoutes);
app.use('/api/packages', packageRoutes);
app.use('/api/templates', templateRoutes);
app.use('/api/yaml', yamlRoutes);
app.use('/api/workspaces', workspaceRoutes);
app.use('/api/plans', planRoutes);

// 404 handler
app.use((req, res) => {
  res.status(404).json({ success: false, error: 'Endpoint not found' });
});

// Global Error Handler
app.use((err, req, res, next) => {
  logger.error('Unhandled server error', { 
    error: err.message, 
    stack: err.stack,
    url: req.originalUrl,
    method: req.method 
  });
  
  return res.status(err.statusCode || 500).json({
    success: false,
    error: err.message || 'Internal Server Error'
  });
});

app.listen(port, () => {
  logger.info(`DevSpaces backend gateway server running on port ${port}`);
});

export default app;
