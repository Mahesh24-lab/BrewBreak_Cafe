const path = require('path');
const http = require('http');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const cookieParser = require('cookie-parser');
const { config, validateRequiredEnv } = require('./config/env');
const { corsOriginDelegate } = require('./config/cors');
const { pool } = require('./config/db');
const { initSocket } = require('./socket');
const { generalApiLimiter } = require('./middleware/rateLimiter');
const { uploadsDir } = require('./middleware/upload');
const { errorHandler } = require('./middleware/errorHandler');

const authRoutes = require('./routes/authRoutes');
const productRoutes = require('./routes/productRoutes');
const { orderRoutes } = require('./routes/orderRoutes');
const paymentRoutes = require('./routes/paymentRoutes');
const notificationRoutes = require('./routes/notificationRoutes');

validateRequiredEnv();

const app = express();
app.set('trust proxy', 1);
const server = http.createServer(app);

// Real-time Socket.IO
initSocket(server);

// Security & CORS
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(
  cors({
    origin: corsOriginDelegate,
    credentials: true,
  })
);

// Preserve rawBody for HMAC webhook verification
app.use(
  express.json({
    limit: '2mb',
    verify: (req, _res, buf) => {
      req.rawBody = buf.toString('utf8');
    },
  })
);
app.use(cookieParser());
app.use('/api', generalApiLimiter);

// Serve uploaded product images and static brand assets (e.g. WhatsApp banner)
app.use('/uploads', express.static(uploadsDir));
app.use('/assets', express.static(path.join(__dirname, 'assets')));

// Health check (verifies NeonDB connectivity)
app.get('/api/health', async (_req, res) => {
  try {
    await pool.query('SELECT 1');
    return res.json({
      status: 'ok',
      brand: 'BREW BREAK. — THE CAFÉ & CO.',
      database: 'NeonDB (PostgreSQL) Connected',
      timestamp: new Date().toISOString(),
    });
  } catch (err) {
    return res.status(503).json({
      status: 'error',
      database: 'NeonDB connection failed',
      error: err.message,
    });
  }
});

// Mount REST API routes
app.use('/api/auth', authRoutes);
app.use('/api/products', productRoutes);
app.use('/api/orders', orderRoutes);
app.use('/api/payments', paymentRoutes);
app.use('/api/notifications', notificationRoutes);

// 404 handler
app.use((_req, res) => {
  res.status(404).json({ error: 'API route not found.' });
});

app.use(errorHandler);

server.listen(config.port, () => {
  console.log(`☕ Brew Break API server running on http://localhost:${config.port}`);
  console.log(`   CORS allowed: *.vercel.app, localhost, and ${config.frontendUrl || '(none)'}`);
});
