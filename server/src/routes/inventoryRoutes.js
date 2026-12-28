import express from 'express';
import { getInventoryLogs, getInventoryReport } from '../controllers/inventoryController.js';
import { protect, management } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.get('/logs', getInventoryLogs);
router.get('/report', management, getInventoryReport);

export default router;
