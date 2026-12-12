import { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { config } from '../config.js';

export interface ManagerJwtPayload {
  username: string;
  displayName: string;
  organization: string;
  role: string;
}

export interface AuthenticatedRequest extends Request {
  manager?: ManagerJwtPayload;
}

export function requireManagerAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Autentikasi pengelola diperlukan (Bearer token).' });
    return;
  }

  const token = authHeader.slice(7).trim();
  try {
    const decoded = jwt.verify(token, config.JWT_SECRET) as ManagerJwtPayload;
    req.manager = decoded;
    next();
  } catch {
    res.status(401).json({ error: 'Token pengelola tidak valid atau kedaluwarsa.' });
  }
}
