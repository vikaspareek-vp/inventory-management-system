import InventoryLog from '../models/InventoryLog.js';
import Product from '../models/Product.js';
import { active } from '../models/archiveFields.js';
import { validateDateInput } from '../utils/dateValidation.js';

const dayMs = 86400000;
const indiaOffsetMs = 330 * 60000;
function startOfDay(date) {
  return new Date(Math.floor((date.getTime() + indiaOffsetMs) / dayMs) * dayMs - indiaOffsetMs);
}

function logUser(viewer) {
  return { path: 'user', select: 'name status', match: viewer?.isDemo ? { isDemo: true } : {} };
}

function visibleLogs(logs, viewer) {
  if (!viewer?.isDemo) return logs;
  // Stock movements keep an actor snapshot even when populate hides the user.
  return logs.map(log => log.user ? log : {
    ...log.toObject(), actorName: 'Private user', actorRole: undefined,
  });
}

/**
 * @desc    Get all inventory logs
 * @route   GET /api/inventory/logs
 * @access  Private (Staff+)
 */
export const getInventoryLogs = async (req, res, next) => {
  try {
    const { product, type, startDate, endDate, page = 1, limit = 20 } = req.query;

    // Validate date inputs
    if (startDate) {
      const startDateError = validateDateInput(startDate, 'Start date');
      if (startDateError) {
        return res.status(400).json({
          success: false,
          message: startDateError,
        });
      }
    }

    if (endDate) {
      const endDateError = validateDateInput(endDate, 'End date');
      if (endDateError) {
        return res.status(400).json({
          success: false,
          message: endDateError,
        });
      }
    }

    const query = {};

    if (product) {
      query.product = product;
    }

    if (type) {
      query.type = type;
    }

    if (startDate || endDate) {
      query.createdAt = {};
      if (startDate) query.createdAt.$gte = startOfDay(new Date(startDate));
      if (endDate) query.createdAt.$lt = new Date(startOfDay(new Date(endDate)).getTime() + dayMs);
    }

    const skip = (parseInt(page) - 1) * parseInt(limit);

    const logs = await InventoryLog.find(query)
      .populate('product', 'name sku')
      .populate(logUser(req.user))
      .skip(skip)
      .limit(parseInt(limit))
      .sort({ createdAt: -1, _id: -1 });

    const total = await InventoryLog.countDocuments(query);

    res.json({
      success: true,
      count: logs.length,
      total,
      page: parseInt(page),
      pages: Math.ceil(total / parseInt(limit)),
      data: visibleLogs(logs, req.user),
    });
  } catch (error) {
    next(error);
  }
};

/**
 * @desc    Get inventory report (dashboard stats)
 * @route   GET /api/inventory/report
 * @access  Private (Admin only)
 */
export const getInventoryReport = async (req, res, next) => {
  try {
    const { period = 'month' } = req.query; // 'day', 'week', 'month'

    // Align Today with the India-time reset and use rolling 7/30-day windows.
    const now = new Date();
    const startDate = period === 'day' ? startOfDay(now)
      : new Date(now.getTime() - (period === 'week' ? 7 : 30) * dayMs);

    const allProducts = await Product.find(active);
    const totalProducts = allProducts.length;
    const lowStockProducts = allProducts.filter((p) => p.quantity > 0 && p.quantity <= p.lowStockThreshold);
    const outOfStockProducts = allProducts.filter((p) => p.quantity === 0);

    // Get recent inventory movements
    const recentLogs = await InventoryLog.find({
      createdAt: { $gte: startDate },
    })
      .populate('product', 'name')
      .populate(logUser(req.user))
      .sort({ createdAt: -1 })
      .limit(10);

    // Calculate total value (if price is available)
    const totalValue = allProducts.reduce((sum, p) => sum + p.quantity * (p.price || 0), 0);

    // Get stock movements summary
    const stockAdded = await InventoryLog.aggregate([
      {
        $match: {
          type: 'add',
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$quantity' },
        },
      },
    ]);

    const stockRemoved = await InventoryLog.aggregate([
      {
        $match: {
          type: 'remove',
          createdAt: { $gte: startDate },
        },
      },
      {
        $group: {
          _id: null,
          total: { $sum: '$quantity' },
        },
      },
    ]);

    res.json({
      success: true,
      data: {
        summary: {
          totalProducts,
          lowStockCount: lowStockProducts.length,
          outOfStockCount: outOfStockProducts.length,
          totalValue: totalValue.toFixed(2),
          stockAdded: stockAdded[0]?.total || 0,
          stockRemoved: stockRemoved[0]?.total || 0,
        },
        lowStockProducts: lowStockProducts.slice(0, 10),
        recentLogs: visibleLogs(recentLogs, req.user),
      },
    });
  } catch (error) {
    next(error);
  }
};
