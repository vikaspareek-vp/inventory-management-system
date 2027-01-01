import jwt from 'jsonwebtoken';
import User from '../models/User.js';

/**
 * Authentication Middleware
 * Protects routes by verifying JWT token
 */
export const authenticate = async (req, res, next) => {
  let token;

  // Check if token exists in headers
  if (req.headers.authorization && req.headers.authorization.startsWith('Bearer')) {
    try {
      // Extract token from "Bearer <token>"
      token = req.headers.authorization.split(' ')[1];

      // Verify token
      const decoded = jwt.verify(token, process.env.JWT_SECRET);

      // Get user from token (without password)
      req.user = await User.findById(decoded.id).select('-password');

      if (!req.user || req.user.status !== 'active' || decoded.version !== req.user.sessionVersion) {
        return res.status(401).json({ message: 'Please sign in again' });
      }

      next();
    } catch (error) {
      console.error('Auth error:', error);
      return res.status(401).json({ message: 'Not authorized, token failed' });
    }
  } else {
    return res.status(401).json({ message: 'Not authorized, no token' });
  }
};

/**
 * Role-based Authorization Middleware
 * Restricts access based on user role (admin only)
 */
// Only the authenticated database record can grant account write access.
export const blockDemo = (req, res, next) => {
  if (req.user.isDemo !== false) {
    // Older clients display the API message directly instead of mapping the code.
    return res.status(403).json({
      success: false,
      code: 'DEMO_ACCOUNT_RESTRICTED',
      message: 'This action is blocked for demo accounts.',
    });
  }
  next();
};

export const adminOnly = (req, res, next) => {
  if (req.user && req.user.role === 'admin') {
    next();
  } else {
    res.status(403).json({ message: 'Access denied. Admin only.' });
  }
};

export const protect = (req, res, next) => authenticate(req, res, () => {
  if (req.user.mustChangePassword) {
    return res.status(403).json({ message: 'Change your temporary password first' });
  }
  next();
});

export const management = (req, res, next) => {
  if (['admin', 'manager'].includes(req.user.role)) return next();
  res.status(403).json({ message: 'Management access required' });
};
