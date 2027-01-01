import express from 'express';
import * as auth from '../controllers/authController.js';
import { authenticate, protect, adminOnly, blockDemo } from '../middleware/auth.js';
import { checkLoginLimit } from '../middleware/loginRateLimiter.js';

const router = express.Router();
const run = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.post('/login', checkLoginLimit, run(auth.login));
router.get('/me', authenticate, auth.getMe);
router.put('/change-password', authenticate, blockDemo, run(auth.changePassword));
router.put('/profile', protect, blockDemo, run(auth.updateProfile));
router.use('/users', protect, adminOnly);
router.get('/users', run(auth.listUsers));
router.get('/users/history', run(auth.history));
router.post('/users', blockDemo, run(auth.manage));
router.patch('/users/:id', blockDemo, run(auth.manage));
export default router;
