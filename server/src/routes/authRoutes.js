import express from 'express';
import * as auth from '../controllers/authController.js';
import { authenticate, protect, adminOnly } from '../middleware/auth.js';

const router = express.Router();
const run = fn => (req, res, next) => Promise.resolve(fn(req, res)).catch(next);
router.post('/login', run(auth.login));
router.get('/me', authenticate, auth.getMe);
router.put('/change-password', authenticate, run(auth.changePassword));
router.put('/profile', protect, run(auth.updateProfile));
router.use('/users', protect, adminOnly);
router.get('/users', run(auth.listUsers));
router.get('/users/history', run(auth.history));
router.post('/users', run(auth.manage));
router.patch('/users/:id', run(auth.manage));
export default router;
