import express from 'express';
import Category from '../models/Category.js';
import { archiveAction } from '../controllers/archiveController.js';
import {
  getCategories,
  getCategory,
  createCategory,
  updateCategory,
} from '../controllers/categoryController.js';
import { protect, management, adminOnly } from '../middleware/auth.js';

const router = express.Router();

router.use(protect);

router.route('/').get(getCategories).post(management, createCategory);
router.route('/:id').get(getCategory).put(management, updateCategory)
  .delete(adminOnly, archiveAction(Category, 'delete'));
router.patch('/:id/archive', management, archiveAction(Category, 'archive'));
router.patch('/:id/restore', management, archiveAction(Category, 'restore'));

export default router;
