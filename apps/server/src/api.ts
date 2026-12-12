import fs from 'node:fs';
import path from 'node:path';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { config } from './config.js';
import { seedDatabase } from './db/seed.js';
import { cekIzinRouter } from './routes/cekIzin.js';
import { managerRouter } from './routes/manager.js';
import { publicRouter } from './routes/public.js';
import { rereadRouter } from './routes/reread.js';
import { tilesHealthRouter } from './routes/tilesHealth.js';
import { widgetRouter } from './routes/widget.js';
import { startWorkerLoops } from './services/workerEngine.js';

seedDatabase();

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors({ origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN, credentials: true }));
app.use(cookieParser());
app.use(express.json({ limit: '100kb' }));

app.use('/api', cekIzinRouter);
app.use('/api/public', publicRouter);
app.use('/api/reread', rereadRouter);
app.use('/api/manager', managerRouter);
app.use('/api', tilesHealthRouter);
app.use('/', widgetRouter);

const webDist = path.join(config.rootDir, 'apps', 'web', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.listen(config.PORT, () => {
  console.log(`GARIS v2 API listening on http://localhost:${config.PORT}`);
  if (config.EMBED_WORKER) {
    startWorkerLoops();
  }
});
