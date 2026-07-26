import jwt from 'jsonwebtoken';
import { config } from '../config.js';

const ISSUER = 'devspaces';

/**
 * Sign token for Image Builder machine-to-machine communications
 * @param {Object} payload 
 * @param {Object} [options] 
 */
export function signImageBuilderToken(payload, options = {}) {
  return jwt.sign(
    { ...payload, iss: ISSUER },
    config.jwtSecrets.imageBuilder,
    { expiresIn: '2h', ...options }
  );
}

/**
 * Verify token using Image Builder secret key
 * @param {string} token 
 */
export function verifyImageBuilderToken(token) {
  return jwt.verify(token, config.jwtSecrets.imageBuilder, { issuer: ISSUER });
}

/**
 * Sign token for User authentication
 * @param {Object} payload 
 * @param {Object} [options] 
 */
export function signUserToken(payload, options = {}) {
  return jwt.sign(
    { ...payload, iss: ISSUER },
    config.jwtSecrets.user,
    { expiresIn: '24h', ...options }
  );
}

/**
 * Verify token using User secret key
 * @param {string} token 
 */
export function verifyUserToken(token) {
  return jwt.verify(token, config.jwtSecrets.user, { issuer: ISSUER });
}
