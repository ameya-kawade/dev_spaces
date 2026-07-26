import { verifyImageBuilderToken } from '../security/jwtService.js';
import { logger } from '../logger.js';

/**
 * Middleware to verify that the request carries a valid Image Builder JWT token
 */
export function verifyImageBuilderMiddleware(req, res, next) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    logger.warn('AuthMiddleware', 'Rejecting webhook call: missing or malformed Authorization header');
    return res.status(401).json({
      error: 'Unauthorized: Missing authorization header'
    });
  }

  const token = authHeader.split(' ')[1];
  try {
    const decoded = verifyImageBuilderToken(token);
    req.user = decoded;
    next();
  } catch (err) {
    logger.warn('AuthMiddleware', `Rejecting webhook call: invalid token - ${err.message}`);
    return res.status(401).json({
      error: 'Unauthorized: Invalid or expired Image Builder token'
    });
  }
}
