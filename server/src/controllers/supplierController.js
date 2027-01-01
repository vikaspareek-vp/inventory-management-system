import { archiveDetails, archiveFilter } from './archiveController.js';
import { active } from '../models/archiveFields.js';
import { record } from '../models/Activity.js';
import Supplier from '../models/Supplier.js';

/**
 * @desc    Get all suppliers
 * @route   GET /api/suppliers
 * @access  Private (Staff+)
 */
export const getSuppliers = async (req, res, next) => {
  try {
    const filter = archiveFilter(req);
    const suppliers = await Supplier.find(filter).sort({ name: 1 });
    res.json({
      success: true,
      count: suppliers.length,
      data: filter.isArchived === true ? await archiveDetails(Supplier, suppliers, req.user) : suppliers,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single supplier
 * @route   GET /api/suppliers/:id
 * @access  Private (Staff+)
 */
export const getSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.findById(req.params.id).select(req.user.isDemo ? '-archivedBy' : '');
    if (!supplier) {
      return res.status(404).json({ message: 'Supplier not found' });
    }
    res.json({
      success: true,
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
};

function supplierFields({ name, contact, email, phone, address }) {
  return { name, contact, email, phone, address };
}

/**
 * @desc    Create supplier
 * @route   POST /api/suppliers
 * @access  Private (Management)
 */
export const createSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.create(supplierFields(req.body));
    await record(req.user, 'Added supplier', supplier);
    res.status(201).json({
      success: true,
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update supplier
 * @route   PUT /api/suppliers/:id
 * @access  Private (Management)
 */
export const updateSupplier = async (req, res, next) => {
  try {
    const supplier = await Supplier.findOneAndUpdate(
      { _id: req.params.id, ...active },
      { $set: supplierFields(req.body) },
      { new: true, runValidators: true }
    );
    if (!supplier) {
      if (await Supplier.exists({ _id: req.params.id })) {
        return res.status(409).json({ message: 'Restore this supplier before editing.' });
      }
      return res.status(404).json({ message: 'Supplier not found' });
    }
    await record(req.user, 'Updated supplier', supplier);

    res.json({
      success: true,
      data: supplier,
    });
  } catch (error) {
    next(error);
  }
};
