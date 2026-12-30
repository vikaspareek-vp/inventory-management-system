import express from 'express';
import Supplier from '../models/Supplier.js';
import { archiveAction } from '../controllers/archiveController.js';
import {
  getSuppliers,
  getSupplier,
  createSupplier,
  updateSupplier,
} from '../controllers/supplierController.js';
import { protect, management, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.route('/').get(getSuppliers).post(management, createSupplier);
router.route('/:id').get(getSupplier).put(management, updateSupplier)
  .delete(adminOnly, archiveAction(Supplier, 'delete'));
router.patch('/:id/archive', management, archiveAction(Supplier, 'archive'));
router.patch('/:id/restore', management, archiveAction(Supplier, 'restore'));

export default router;
