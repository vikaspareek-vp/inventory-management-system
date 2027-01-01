import mongoose from 'mongoose';
import Category from '../models/Category.js';
import Supplier from '../models/Supplier.js';
import { active } from '../models/archiveFields.js';
import { archiveDetails, archiveFilter } from './archiveController.js';
import { record } from '../models/Activity.js';
import Product from '../models/Product.js';
import InventoryLog from '../models/InventoryLog.js';

/**
 * @desc    Get all products with search, filter, and pagination
 * @route   GET /api/products
 * @access  Private (Staff+)
 */
export const getProducts = async (req, res, next) => {
  try {
    const { search, category, supplier, lowStock, page = 1, limit = 10 } = req.query;

    // Build query
    const query = { ...archiveFilter(req) };

    if (search) {
      query.$or = [
        { name: { $regex: search, $options: 'i' } },
        { sku: { $regex: search, $options: 'i' } },
        { description: { $regex: search, $options: 'i' } },
      ];
    }

    if (category) {
      query.category = category;
    }

    if (supplier) {
      query.supplier = supplier;
    }

    if (query.isArchived !== true && lowStock === 'true') {
      // Out-of-stock items have a separate count on the dashboard.
      const products = await Product.find(query).populate('category supplier', '-archivedBy');
      const lowStockProducts = products.filter((p) => p.quantity > 0 && p.quantity <= p.lowStockThreshold);
      return res.json({
        success: true,
        count: lowStockProducts.length,
        data: lowStockProducts,
      });
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const products = await Product.find(query)
      .populate('category supplier', 'name isArchived')
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1 });

    const total = await Product.countDocuments(query);

    res.json({
      success: true,
      count: products.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: query.isArchived === true ? await archiveDetails(Product, products, req.user) : products,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get single product
 * @route   GET /api/products/:id
 * @access  Private (Staff+)
 */
export const getProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id)
      .select(req.user.isDemo ? '-archivedBy' : '')
      .populate('category', 'name isArchived')
      .populate('supplier', 'name contact email isArchived');

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

// Write each new reference so a concurrent archive conflicts with assignment.
// A read alone could pass on a stale transaction snapshot.
async function validateAssignments(fields, session) {
  for (const [field, Model] of [['category', Category], ['supplier', Supplier]]) {
    if (!Object.hasOwn(fields, field)) continue;
    const id = fields[field];
    if (!mongoose.isObjectIdOrHexString(id)) {
      throw Object.assign(new Error('Invalid ' + field), { statusCode: 400 });
    }
    const { matchedCount } = await Model.updateOne(
      { _id: id, ...active }, { $inc: { __v: 1 } }, { session, timestamps: false }
    );
    if (!matchedCount) {
      throw Object.assign(new Error('Choose an active ' + field + '.'), { statusCode: 400 });
    }
  }
}

/**
 * @desc    Create new product
 * @route   POST /api/products
 * @access  Private (Management)
 */
export const createProduct = async (req, res, next) => {
  try {
    const product = await mongoose.connection.transaction(async session => {
      const fields = Object.fromEntries(Object.entries(req.body).filter(
        ([field]) => editableFields.has(field) || field === 'quantity'
      ));
      await validateAssignments(fields, session);
      const [created] = await Product.create([fields], { session });

      // The initial balance is already stored on the product.
      if (created.quantity > 0) {
        await InventoryLog.create([{
          product: created._id,
          type: 'add',
          quantity: created.quantity,
          previousQuantity: 0,
          newQuantity: created.quantity,
          reason: 'Opening Stock',
          user: req.user._id,
          actorName: req.user.name,
          actorRole: req.user.role,
        }], { session });
      }

      await record(req.user, 'Added product', created, session);
      return created;
    });

    // Populate references
    await product.populate('category', 'name');
    await product.populate('supplier', 'name');

    res.status(201).json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

const editableFields = new Set([
  'name', 'description', 'sku', 'category', 'supplier', 'lowStockThreshold', 'price', 'unit',
]);

// PATCH /api/products/:id — stock movements are independent of detail revisions.
export const updateProduct = async (req, res, next) => {
  try {
    const { __v, ...changes } = req.body ?? {};
    if (!Number.isSafeInteger(__v) || __v < 0) {
      return res.status(400).json({ message: 'A valid product version is required' });
    }
    const fields = Object.keys(changes);
    if (!fields.length || fields.some(field => !editableFields.has(field))) {
      return res.status(400).json({ message: 'Provide editable product details only. Use a stock movement to change quantity.' });
    }
    const product = await mongoose.connection.transaction(async session => {
      const updated = await Product.findOneAndUpdate(
        { _id: req.params.id, __v, ...active },
        { $set: changes, $inc: { __v: 1 } },
        { new: true, runValidators: true, session }
      );
      if (!updated) return null;
      await validateAssignments(changes, session);
      await record(req.user, 'Updated product', updated, session);
      return updated;
    });
    if (!product) {
      const current = await Product.findById(req.params.id).select('isArchived');
      if (!current) return res.status(404).json({ message: 'Product not found' });
      if (current.isArchived) return res.status(409).json({ message: 'Restore this product before editing.' });
      return res.status(409).json({ code: 'STALE_PRODUCT', message: 'This product has changed. Reload the latest details before saving.' });
    }
    await product.populate('category supplier', 'name isArchived');

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Update product stock (add/remove)
 * @route   PUT /api/products/:id/stock
 * @access  Private (Staff+)
 */
export const updateStock = async (req, res, next) => {
  try {
    const { type, quantity: input, reason } = req.body;
    if (type !== 'add' && type !== 'remove') {
      return res.status(400).json({ message: 'Invalid type. Use "add" or "remove"' });
    }

    const quantity = typeof input === 'string' && /^\d+$/.test(input) ? Number(input) : input;
    if (!Number.isSafeInteger(quantity) || quantity <= 0) {
      return res.status(400).json({ message: 'Quantity must be a positive whole number' });
    }
    if (reason != null && typeof reason !== 'string') {
      return res.status(400).json({ message: 'Reason must be text' });
    }

    // Check the balance and apply the change in the same MongoDB operation.
    const delta = type === 'add' ? quantity : -quantity;
    const balance = type === 'add'
      ? { $lte: Number.MAX_SAFE_INTEGER - quantity }
      : { $gte: quantity };
    // The driver can retry this callback. Only send a response after commit.
    const product = await mongoose.connection.transaction(async session => {
      const updated = await Product.findOneAndUpdate(
        { _id: req.params.id, quantity: balance, ...active },
        { $inc: { quantity: delta } },
        { new: true, session },
      );
      if (!updated) return null;

      await InventoryLog.create([{
        product: updated._id,
        type,
        quantity,
        previousQuantity: updated.quantity - delta,
        newQuantity: updated.quantity,
        reason,
        user: req.user._id,
        actorName: req.user.name,
        actorRole: req.user.role,
      }], { session });

      return updated;
    });
    if (!product) {
      const current = await Product.findById(req.params.id).select('isArchived');
      if (!current) return res.status(404).json({ message: 'Product not found' });
      if (current.isArchived) return res.status(409).json({ message: 'Restore this product before changing stock.' });
      return res.status(400).json({
        message: type === 'remove' ? 'Insufficient stock' : 'Stock quantity is too large',
      });
    }

    await product.populate('category', 'name');
    await product.populate('supplier', 'name');

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};
