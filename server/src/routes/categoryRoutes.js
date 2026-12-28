import express from 'express';
import {
  getCategories,
  getCategory,
  createCategory,
  updateCategory,
  deleteCategory,
} from '../controllers/categoryController.js';
import { protect, management } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.route('/').get(getCategories).post(management, createCategory);
router.route('/:id').get(getCategory).put(management, updateCategory).delete(management, deleteCategory);

export default router;
