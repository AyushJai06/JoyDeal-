const express = require('express');
const cors = require('cors');
const { env } = require('./config/env');
const ApiError = require('./utils/ApiError');
const { notFound, errorHandler } = require('./middleware/errorMiddleware');
const { securityHeaders } = require('./middleware/securityHeadersMiddleware');

const authRoutes = require('./routes/authRoutes');
const userRoutes = require('./routes/userRoutes');
const productRoutes = require('./routes/productRoutes');
const categoryRoutes = require('./routes/categoryRoutes');
const cartRoutes = require('./routes/cartRoutes');
const orderRoutes = require('./routes/orderRoutes');
const adminRoutes = require('./routes/adminRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const displayPanelRoutes = require('./routes/displayPanelRoutes');

const app = express();

// Trust one reverse-proxy hop when running on Vercel or behind an explicit single proxy
const trustedProxyHops = process.env.VERCEL ? 1 : Number(process.env.TRUST_PROXY_HOPS || 0);
app.set('trust proxy', trustedProxyHops > 0 ? trustedProxyHops : false);
app.disable('x-powered-by');
app.use(securityHeaders);

// CORS configured from environment variable + Vercel deployment hostnames
const allowedOrigins = [
  ...env.frontendUrl
    .split(',')
    .map((origin) => origin.trim())
    .filter(Boolean),
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_BRANCH_URL ? [`https://${process.env.VERCEL_BRANCH_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL
    ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`]
    : []),
];

app.use(
  cors({
    origin(origin, callback) {
      if (!origin || allowedOrigins.includes(origin)) {
        return callback(null, true);
      }
      return callback(new ApiError(403, `Origin ${origin} not allowed by CORS`));
    },
    credentials: true,
  })
);

app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: true }));

// API Healthcheck
app.get('/api/health', (_req, res) => {
  res.status(200).json({
    success: true,
    service: 'joydeal-backend',
    environment: env.nodeEnv,
    timestamp: new Date().toISOString(),
  });
});

// Mount REST API route groups
app.use('/api/auth', authRoutes);
app.use('/api/users', userRoutes);
app.use('/api/products', productRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/cart', cartRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/display-panel', displayPanelRoutes);

// 404 & Centralized Error Handler
app.use(notFound);
app.use(errorHandler);

module.exports = app;
