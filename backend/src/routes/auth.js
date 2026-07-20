import express from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { get, run } from '../config/database.js';
import { authenticateJWT } from '../middleware/auth.js';
import logger from '../utils/logger.js';

const router = express.Router();
const JWT_SECRET = process.env.JWT_SECRET || 'super-secret-dev-spaces-key-change-in-production';

// User Registration
router.post('/register', async (req, res) => {
  const { username, password, email } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password are required' });
  }

  // Validate username format
  if (!/^[a-zA-Z0-9_-]{3,20}$/.test(username)) {
    return res.status(400).json({ 
      success: false, 
      message: 'Username must be 3-20 characters long and contain only alphanumeric characters, underscores, or dashes.' 
    });
  }

  try {
    const existing = await get('SELECT * FROM users WHERE username = ?', [username]);
    if (existing) {
      return res.status(409).json({ success: false, message: 'Username is already taken' });
    }

    const salt = await bcrypt.genSalt(10);
    const hash = await bcrypt.hash(password, salt);

    const result = await run(
      'INSERT INTO users (username, password_hash, email) VALUES (?, ?, ?)',
      [username, hash, email || null]
    );

    logger.info(`User registered successfully: ${username}`);
    return res.status(201).json({
      success: true,
      message: 'User registered successfully',
      user: { id: result.lastID, username, email: email || null }
    });
  } catch (err) {
    logger.error('Registration error', { error: err.message });
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// User Login
router.post('/login', async (req, res) => {
  const { username, password } = req.body;

  if (!username || !password) {
    return res.status(400).json({ success: false, message: 'Username and password are required' });
  }

  try {
    const user = await get('SELECT * FROM users WHERE username = ?', [username]);
    if (!user) {
      return res.status(401).json({ success: false, message: 'Invalid username or password' });
    }

    const match = await bcrypt.compare(password, user.password_hash);
    if (!match) {
      return res.status(401).json({ success: false, message: 'Invalid username or password' });
    }

    const token = jwt.sign(
      { id: user.id, username: user.username, email: user.email },
      JWT_SECRET,
      { expiresIn: '24h' }
    );

    logger.info(`User logged in: ${username}`);
    return res.json({
      success: true,
      message: 'Login successful',
      token,
      user: { id: user.id, username: user.username, email: user.email }
    });
  } catch (err) {
    logger.error('Login error', { error: err.message });
    return res.status(500).json({ success: false, message: 'Internal server error' });
  }
});

// Get Current User Profile
router.get('/me', authenticateJWT, async (req, res) => {
  return res.json({
    success: true,
    user: req.user
  });
});

export default router;
