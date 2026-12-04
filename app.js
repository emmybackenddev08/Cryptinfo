import express from 'express';
import helmet from 'helmet';
import errorHandler from './middleware/errorMiddleware.js';

const app = express();

// Set common HTTP security headers and parse small JSON request bodies.
app.use(helmet());
app.use(express.json({ limit: '10kb' }));

// A lightweight endpoint for checking that the API process is responding.
app.get('/api/health', (req, res) => {
  res.status(200).json({
    status: 'ok',
    service: 'CryptInfo API',
    timestamp: new Date().toISOString(),
  });
});

app.use((req, res) => {
  res.status(404).json({ error: 'Route not found' });
});

app.use(errorHandler);

export default app;
