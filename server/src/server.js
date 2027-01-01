import express from 'express';
import dotenv from 'dotenv';
import { frontendCors } from './config/frontendCors.js';
import connectDB from './config/database.js';
import { trustRenderProxy } from './config/renderProxy.js';
import { createLoginLimits } from './middleware/loginRateLimiter.js';
import { errorHandler } from './middleware/errorHandler.js';

// Import routes
import authRoutes from './routes/authRoutes.js';
import productRoutes from './routes/productRoutes.js';
import categoryRoutes from './routes/categoryRoutes.js';
import supplierRoutes from './routes/supplierRoutes.js';
import inventoryRoutes from './routes/inventoryRoutes.js';
import { handleDemoReset } from './routes/demoReset.js';

// Load environment variables
dotenv.config();
const corsMiddleware = frontendCors(process.env.CLIENT_URL);

// Connect to database
const db = await connectDB();

// Initialize Express app
const app = express();
if (process.env.RENDER === 'true') app.set('trust proxy', trustRenderProxy);
app.locals.loginLimits = await createLoginLimits(db);

// Middleware
app.use(corsMiddleware);
app.use(express.json()); // Parse JSON bodies
app.use(express.urlencoded({ extended: true })); // Parse URL-encoded bodies

// Health check route
app.get('/api/health', (req, res) => {
  res.json({ message: 'Inventory Management API is running!' });
});

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/suppliers', supplierRoutes);
app.use('/api/inventory', inventoryRoutes);
app.post('/api/demo/reset', handleDemoReset);

// Error handler (must be last)
app.use(errorHandler);

// Start server
const PORT = process.env.PORT || 5000;
app.listen(PORT, () => {
  console.log(`🚀 Server running on port ${PORT}`);
  console.log(`📡 Environment: ${process.env.NODE_ENV || 'development'}`);
});
