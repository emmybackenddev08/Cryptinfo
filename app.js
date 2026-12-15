import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import errorHandler from './middleware/errorMiddleware.js';
import marketRoutes from './routes/marketRoutes.js';
import snapshotRoutes from './routes/snapshotRoutes.js';
import analyticsRoutes from './routes/analyticsRoutes.js';
import tokenRoutes from './routes/tokenRoutes.js';
import apiRateLimit from './middleware/rateLimitimgMiddleware.js';
import mediaRoutes from './routes/mediaRoutes.js';
import verificationRoutes from './routes/verificationRoutes.js';

const app = express();
app.set('trust proxy', 1);
const publicDirectory = path.join(path.dirname(fileURLToPath(import.meta.url)), 'public');
const allowedOrigins = (process.env.CORS_ORIGIN || 'http://localhost:5173')
  .split(',')
  .map((origin) => origin.trim())
  .filter(Boolean);

// Set common HTTP security headers and parse small JSON request bodies.
app.use(helmet());
app.use(cors({ origin: allowedOrigins }));
app.use(express.json({ limit: '1mb' }));
app.use('/api', apiRateLimit);

// A lightweight endpoint for checking that the API process is responding.
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'CryptInfo API',
    timestamp: new Date().toISOString(),
  });
});

app.use('/api/markets', marketRoutes);
app.use('/api/analytics', analyticsRoutes);
app.use('/api/tokens', tokenRoutes);
app.use('/api/media', mediaRoutes);
app.use('/api/snapshots', snapshotRoutes);
app.use('/api/verification', verificationRoutes);

// Serve the dashboard from the same origin as the API.
app.use(express.static(publicDirectory));

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use(errorHandler);

export default app;
