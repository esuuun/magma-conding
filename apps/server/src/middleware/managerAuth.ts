import crypto from 'node:crypto';
import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export interface ManagerSession {
  id: string;
  name: string;
  role: string;
  email: string;
}

export interface ManagerRequest extends Request {
  manager?: ManagerSession;
}

export function issueManagerCookies(res: Response, manager: ManagerSession) {
  const accessToken = jwt.sign(manager, config.JWT_SECRET, { expiresIn: '15m' });
  const refreshToken = jwt.sign({ id: manager.id, type: 'refresh' }, config.JWT_SECRET, { expiresIn: '8h' });
  const csrfToken = crypto.randomBytes(24).toString('hex');
  const isProd = process.env.NODE_ENV === 'production' || process.env.VERCEL === '1';

  res.cookie('garis_access', accessToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 15 * 60 * 1000,
  });
  res.cookie('garis_refresh', refreshToken, {
    httpOnly: true,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 8 * 3600 * 1000,
  });
  res.cookie('garis_csrf', csrfToken, {
    httpOnly: false,
    sameSite: 'lax',
    secure: isProd,
    maxAge: 8 * 3600 * 1000,
  });

  return csrfToken;
}

export function requireManagerAuth(req: ManagerRequest, res: Response, next: NextFunction) {
  const token = req.cookies?.garis_access;
  if (!token) {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Sesi pengelola tidak ditemukan. Silakan masuk.' } });
    return;
  }

  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as ManagerSession & { type?: string };
    if (decoded.type === 'refresh') throw new Error('refresh token used as access token');
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      const csrfCookie = req.cookies?.garis_csrf;
      const csrfHeader = req.headers['x-csrf-token'];
      if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
        res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Token CSRF tidak valid.' } });
        return;
      }
    }
    req.manager = decoded;
    next();
  } catch {
    res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Sesi kamu berakhir. Masuk lagi untuk melanjutkan.' } });
  }
}
