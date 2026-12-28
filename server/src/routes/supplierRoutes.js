import express from 'express';
import {
  getSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
  deleteSupplier,
} from '../controllers/supplierController.js';
import { protect, management } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.route('/').get(getSuppliers).post(management, createSupplier);
router.route('/:id').get(getSupplier).put(management, updateSupplier).delete(management, deleteSupplier);

export default router;
