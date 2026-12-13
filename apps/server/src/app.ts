import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express, { NextFunction, Request, Response } from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { seedDatabase } from './db/seed.js';
import { cekIzinRouter } from './routes/cekIzin.js';
import { demoRouter } from './routes/demo.js';
import { managerRouter } from './routes/manager.js';
import { publicRouter } from './routes/public.js';
import { rereadRouter } from './routes/reread.js';
import { tilesHealthRouter } from './routes/tilesHealth.js';
import { widgetRouter } from './routes/widget.js';
import { ensureFreshMagmaData } from './services/workerEngine.js';

seedDatabase();

export const app = express();

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
    frameguard: false,
  })
);
// The partner widget is meant to be framed; every other page is not
app.use((req, res, next) => {
  if (!req.path.startsWith('/widget')) res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  next();
});
app.use(cors({ origin: config.CORS_ORIGIN.split(',').map((o) => o.trim()), credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));

if (config.isVercel) {
  app.use('/api', (req, _res, next) => {
    if (req.path.startsWith('/tiles/wms') || req.path.startsWith('/public/webhook-sink')) {
      next();
      return;
    }
    ensureFreshMagmaData(8000).then(() => next(), () => next());
  });
}

app.use('/api', cekIzinRouter);
app.use('/api/demo', demoRouter);
app.use('/api/public', publicRouter);
app.use('/api/reread', rereadRouter);
app.use('/api/manager', managerRouter);
app.use('/api', tilesHealthRouter);
app.use('/', widgetRouter);
app.use('/api', (_req, res) => {
  res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Endpoint tidak ditemukan.' } });
});

const webDist = path.join(config.rootDir, 'apps', 'web', 'dist');
if (!config.isVercel && fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

// Log details server side, never leak them to the client
app.use((err: Error & { status?: number }, _req: Request, res: Response, _next: NextFunction) => {
  const status = err.status && err.status < 500 ? err.status : 500;
  if (status === 500) console.error('[api] unhandled error:', err.message);
  res.status(status).json({
    error: { code: status === 500 ? 'INTERNAL' : 'VALIDATION', message: 'Terjadi kendala. Coba lagi dalam beberapa saat.' },
  });
});

export default app;
