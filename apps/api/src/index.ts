import fs from 'node:fs';
import path from 'node:path';
import cors from 'cors';
import express from 'express';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { config } from './config.js';
import { authRouter } from './routes/auth.js';
import { capWmsRouter } from './routes/cap.js';
import { cekIzinRouter } from './routes/cekIzin.js';
import { governanceRouter } from './routes/governance.js';
import { volcanoesRouter } from './routes/volcanoes.js';

const app = express();

app.use(
  helmet({
    contentSecurityPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
app.use(cors({ origin: config.CORS_ORIGIN === '*' ? true : config.CORS_ORIGIN }));
app.use(express.json({ limit: '100kb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'garis-v2-api', timestamp: new Date().toISOString() });
});

app.use('/api/auth', authRouter);
app.use('/api/volcanoes', volcanoesRouter);
app.use('/api/governance', governanceRouter);
app.use('/api', cekIzinRouter);
app.use('/api', capWmsRouter);

app.get('/api/widget.js', (req, res) => {
  const code = String(req.query.code ?? 'MAR').replace(/[^A-Z0-9]/gi, '').toUpperCase();
  const origin = `${req.protocol}://${req.get('host')}`;
  res.setHeader('Content-Type', 'application/javascript; charset=utf-8');
  res.send(`(function(){
  var target = document.currentScript.parentElement;
  var box = document.createElement('div');
  box.style.cssText = 'font-family:Inter,sans-serif;border:1px solid #d4561f;background:#fffaf1;color:#1d1712;padding:12px 14px;border-radius:10px;max-width:440px;font-size:13px;';
  box.innerHTML = 'Memuat status resmi PVMBG...';
  target.appendChild(box);
  fetch('${origin}/api/volcanoes/${code}/assessment')
    .then(function(r){ return r.json(); })
    .then(function(d){
      var v = d.volcano || {};
      var g = d.activeGovernance;
      var pos = g ? g.max_allowed_pos_name : (d.heroTrail ? d.heroTrail.recommendedSafePosName : 'Cek pos');
      box.innerHTML = '<strong>GARIS Gate: ' + (v.name || '${code}') + '</strong> (' + (v.statusText || 'Status') + ')<br>' +
        '<span>Batas Pos Aktif: <b>' + pos + '</b></span><br>' +
        '<small style="color:#5e5246">Sumber: MAGMA Indonesia, PVMBG · Bukan kanal peringatan resmi PVMBG</small>';
    })
    .catch(function(){ box.innerHTML = 'Gagal memuat status GARIS.'; });
})();`);
});

const webDist = path.join(config.rootDir, 'apps', 'web', 'dist');
if (fs.existsSync(webDist)) {
  app.use(express.static(webDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(webDist, 'index.html'));
  });
}

app.listen(config.PORT, () => {
  console.log(`GARIS v2 API listening on http://localhost:${config.PORT}`);
});
