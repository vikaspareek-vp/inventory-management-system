import express from 'express';
import Product from '../models/Product.js';
import { archiveAction } from '../controllers/archiveController.js';
import {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  updateStock,
} from '../controllers/productController.js';
import { protect, management, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(protect);

router.route('/').get(getProducts).post(management, createProduct);
router.route('/:id').get(getProduct).patch(management, updateProduct)
  .delete(adminOnly, archiveAction(Product, 'delete'));
router.patch('/:id/archive', management, archiveAction(Product, 'archive'));
router.patch('/:id/restore', management, archiveAction(Product, 'restore'));
router.put('/:id/stock', updateStock);

export default router;
