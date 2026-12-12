import { NextFunction, Request, Response } from 'express';
import rateLimit from 'express-rate-limit';
import { sha256Hex } from '../crypto/tokenVault.js';
import { db } from '../db/database.js';

export interface PartnerRequest extends Request {
  platform?: { id: string; name: string; origin: string };
}

export const partnerRateLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 60,
  keyGenerator: (req) => String(req.headers['x-api-key'] ?? req.ip ?? 'anon'),
  handler: (_req, res) => {
    res.status(429).json({
      error: { code: 'RATE_LIMITED', message: 'Terlalu banyak permintaan API. Coba lagi dalam 1 menit.' },
    });
  },
});

export function requirePartnerApiKey(req: PartnerRequest, res: Response, next: NextFunction) {
  const key = String(req.headers['x-api-key'] ?? '').trim();
  if (!key) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Header X-API-Key wajib disertakan.' } });
    return;
  }
  const hash = sha256Hex(key);
  const plat = db.prepare('SELECT id, name, origin FROM platforms WHERE api_key_hash = ?').get(hash) as
    | { id: string; name: string; origin: string }
    | undefined;
  if (!plat) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'API key platform tidak valid.' } });
    return;
  }
  req.platform = plat;
  next();
}
