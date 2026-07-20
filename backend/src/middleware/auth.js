import jwt from 'jsonwebtoken';
import { get, run } from '../config/database.js';
import logger from '../utils/logger.js';

const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-dev-spaces-key-change-in-production';

export async function authenticateJWT(req, res, next) {
  const authHeader = req.headers.authorization;

  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.substring(7);
    try {
      const decoded = jwt.verify(token, JWT_SECRET);
      req.user = {
        id: decoded.id,
        username: decoded.username,
        email: decoded.email
      };
      return next();
    } catch (err) {
      logger.warn('Failed to verify JWT token', { error: err.message });
      return res.status(401).json({ success: false, message: 'Invalid or expired authentication token' });
    }
  }

  // Auto-fallback guest mode to ensure backward compatibility with unauthenticated frontends
  try {
    let guestUser = await get('SELECT * FROM users WHERE username = ?', ['guest']);
    if (!guestUser) {
      logger.info('Initializing default guest user in database...');
      // Create guest user with dummy password hash
      const result = await run(
        'INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?)',
        ['guest', '$2a$10$GuestDummyPasswordHashPlaceholderDoesNotExistValue', 'guest@example.com']
      );
      guestUser = {
        id: result.lastID,
        username: 'guest',
        email: 'guest@example.com'
      };
    }

    req.user = {
      id: guestUser.id,
      username: guestUser.username,
      email: guestUser.email
    };
    
    logger.debug('No authorization header found, falling back to guest mode session', { username: 'guest' });
    return next();
  } catch (err) {
    logger.error('Error during fallback guest authentication setup', { error: err.message });
    return res.status(500).json({ success: false, message: 'Internal authentication fallback error' });
  }
}
