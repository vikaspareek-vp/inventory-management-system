import { archiveDetails, archiveFilter } from './archiveController.js';
import { active } from '../models/archiveFields.js';
import { record } from '../models/Activity.js';
import Category from '../models/Category.js';

/**
 * @desc    Get all categories
 * @route   GET /api/categories
 * @access  Private (Staff+)
 */
export const getCategories = async (req, res, next) => {
  try {
    const filter = archiveFilter(req);
    const categories = await Category.find(filter).sort({ name: 1 });
    res.json({
      success: true,
      count: categories.length,
      data: filter.isArchived === true ? await archiveDetails(Category, categories, req.user) : categories,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single category
 * @route   GET /api/categories/:id
 * @access  Private (Staff+)
 */
export const getCategory = async (req, res, next) => {
  try {
    const category = await Category.findById(req.params.id).select(req.user.isDemo ? '-archivedBy' : '');
    if (!category) {
      return res.status(404).json({ message: 'Category not found' });
    }
    res.json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

function categoryFields({ name, description }) {
  return { name, description };
}

/**
 * @desc    Create category
 * @route   POST /api/categories
 * @access  Private (Management)
 */
export const createCategory = async (req, res, next) => {
  try {
    const category = await Category.create(categoryFields(req.body));
    await record(req.user, 'Added category', category);
    res.status(201).json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update category
 * @route   PUT /api/categories/:id
 * @access  Private (Management)
 */
export const updateCategory = async (req, res, next) => {
  try {
    const category = await Category.findOneAndUpdate(
      { _id: req.params.id, ...active },
      { $set: categoryFields(req.body) },
      { new: true, runValidators: true }
    );
    if (!category) {
      if (await Category.exists({ _id: req.params.id })) {
        return res.status(409).json({ message: 'Restore this category before editing.' });
      }
      return res.status(404).json({ message: 'Category not found' });
    }
    await record(req.user, 'Updated category', category);

    res.json({
      success: true,
      data: category,
    });
  } catch (error) {
    next(error);
  }
};
