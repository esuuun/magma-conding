import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import { z } from 'zod';
import { config } from '../config.js';
import { db } from '../db/database.js';
import { AuthenticatedRequest, requireManagerAuth } from '../middleware/auth.js';

export const authRouter = Router();

const loginSchema = z.object({
  username: z.string().min(3).max(50),
  password: z.string().min(6).max(100),
});

authRouter.post('/login', (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Username dan password wajib diisi.' });
    return;
  }

  const user = db
    .prepare('SELECT username, display_name, organization, password_hash, role FROM manager_users WHERE username = ?')
    .get(parsed.data.username) as
    | { username: string; display_name: string; organization: string; password_hash: string; role: string }
    | undefined;

  if (!user || !bcrypt.compareSync(parsed.data.password, user.password_hash)) {
    res.status(401).json({ error: 'Username atau password salah.' });
    return;
  }

  const payload = {
    username: user.username,
    displayName: user.display_name,
    organization: user.organization,
    role: user.role,
  };

  const token = jwt.sign(payload, config.JWT_SECRET, { expiresIn: '12h' });
  res.json({ token, manager: payload });
});

authRouter.get('/me', requireManagerAuth, (req: AuthenticatedRequest, res) => {
  res.json({ manager: req.manager });
});
