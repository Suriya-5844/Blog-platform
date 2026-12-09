import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import path from 'node:path';
import { mkdir } from 'node:fs/promises';
import { config } from './config.js';
import { pool } from './db.js';
import { errorHandler } from './middleware.js';
import { router } from './routes.js';

const app = express();
await mkdir(config.uploadDir, { recursive: true });
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));
app.use(cors({ origin: config.clientUrl, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/uploads', express.static(path.resolve(config.uploadDir), { dotfiles: 'deny', maxAge: '1d' }));
app.use('/api/auth', rateLimit({
  windowMs: 15 * 60 * 1000, limit: 30, standardHeaders: true, legacyHeaders: false,
  handler: (_req, res) => res.status(429).json({ success: false, error: 'Too many authentication attempts. Try again later.' })
}));
app.get('/api/health', async (_req, res, next) => {
  try { await pool.query('SELECT 1'); res.json({ success: true, data: { status: 'ok', database: 'connected' } }); }
  catch (error) { next(error); }
});
app.use('/api', router);
app.use((_req, res) => res.status(404).json({ success: false, error: 'Route not found' }));
app.use(errorHandler);

app.listen(config.port, () => console.log(`BlogSphere API listening on http://localhost:${config.port}`));
