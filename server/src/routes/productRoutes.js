import express from 'express';
import {
  getProducts,
  getProduct,
  createProduct,
  updateProduct,
  deleteProduct,
  updateStock,
} from '../controllers/productController.js';
import { protect, management, adminOnly } from '../middleware/auth.js';

const router = express.Router();

// All routes require authentication
router.use(protect);

router.route('/').get(getProducts).post(management, createProduct);
router.route('/:id').get(getProduct).patch(management, updateProduct).delete(adminOnly, deleteProduct);
router.put('/:id/stock', updateStock);

export default router;
