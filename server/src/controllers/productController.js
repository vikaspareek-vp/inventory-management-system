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
    const query = {};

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

    if (lowStock === 'true') {
      // Find products where quantity <= lowStockThreshold
      const products = await Product.find(query).populate('category supplier');
      const lowStockProducts = products.filter((p) => p.quantity <= p.lowStockThreshold);
      return res.json({
        success: true,
        count: lowStockProducts.length,
        data: lowStockProducts,
      });
    }

    // Pagination
    const skip = (parseInt(page) - 1) * parseInt(limit);

    const products = await Product.find(query)
      .populate('category', 'name')
      .populate('supplier', 'name')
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
      data: products,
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
      .populate('category', 'name')
      .populate('supplier', 'name contact email');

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

/**
 * @desc    Create new product
 * @route   POST /api/products
 * @access  Private (Admin only)
 */
export const createProduct = async (req, res, next) => {
  try {
    const product = await Product.create(req.body);
    await record(req.user, 'Added product', product);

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

/**
 * @desc    Update product
 * @route   PUT /api/products/:id
 * @access  Private (Admin only)
 */
export const updateProduct = async (req, res, next) => {
  try {
    let product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    product = await Product.findByIdAndUpdate(req.params.id, req.body, {
      new: true,
      runValidators: true,
    }).populate('category', 'name').populate('supplier', 'name');
    await record(req.user, 'Updated product', product);

    res.json({
      success: true,
      data: product,
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Delete product
 * @route   DELETE /api/products/:id
 * @access  Private (Admin only)
 */
export const deleteProduct = async (req, res, next) => {
  try {
    const product = await Product.findById(req.params.id);

    if (!product) {
      return res.status(404).json({ message: 'Product not found' });
    }

    await product.deleteOne();
    await record(req.user, 'Deleted product', product);

    res.json({
      success: true,
      message: 'Product deleted successfully',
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
    const product = await Product.findOneAndUpdate(
      { _id: req.params.id, quantity: balance },
      { $inc: { quantity: delta } },
      { new: true },
    );
    if (!product) {
      if (!(await Product.exists({ _id: req.params.id }))) {
        return res.status(404).json({ message: 'Product not found' });
      }
      return res.status(400).json({
        message: type === 'remove' ? 'Insufficient stock' : 'Stock quantity is too large',
      });
    }

    // The returned balance belongs to this update, even if another request follows it.
    await InventoryLog.create({
      product: product._id,
      type,
      quantity,
      previousQuantity: product.quantity - delta,
      newQuantity: product.quantity,
      reason,
      user: req.user._id,
      actorName: req.user.name,
      actorRole: req.user.role,
    });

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
