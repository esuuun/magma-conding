import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.join(rootDir, '.env') });

const isVercel = process.env.VERCEL === '1';
const defaultPublicUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL
  ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
  : process.env.VERCEL_URL
    ? `https://${process.env.VERCEL_URL}`
    : 'http://localhost:3001';

const flag = (fallback: 'true' | 'false') =>
  z.string().default(fallback).transform((v) => v === 'true');

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  MAGMA_BASE_URL: z.string().url().default('https://vsi.esdm.go.id/data'),
  MAGMA_APP_ID: z.string().min(1),
  MAGMA_SECRET_KEY: z.string().min(1),
  MAGMA_CACHED_TOKEN: z.string().optional(),
  MAGMA_CACHED_TOKEN_EXPIRES_AT: z.string().optional(),
  // Serverless instances forget the last login time, so they may not log in by default (§3.2)
  MAGMA_ALLOW_LOGIN: flag(isVercel ? 'false' : 'true'),
  TOKEN_ENC_KEY: z.string().length(64, 'TOKEN_ENC_KEY must be 64 hex chars (32 bytes)'),
  JWT_SECRET: z.string().min(16),
  SQLITE_PATH: z.string().default(isVercel ? '/tmp/garis.sqlite' : './data/garis.sqlite'),
  PUBLIC_BASE_URL: z.string().url().default(defaultPublicUrl),
  CORS_ORIGIN: z.string().default(isVercel ? defaultPublicUrl : 'http://localhost:5173'),
  POLL_VAR_S: z.coerce.number().int().min(3).default(120),
  POLL_VISUAL_S: z.coerce.number().int().min(3).default(600),
  STALE_AFTER_S: z.coerce.number().int().positive().default(600),
  WMS_OVERLAY: flag('false'),
  // Show a clearly labelled archive when MAGMA cannot be reached (committee advice, 13 Dec 2026)
  ARCHIVE_FALLBACK: flag(isVercel ? 'true' : 'false'),
  EMBED_WORKER: flag(isVercel ? 'false' : 'true'),
  // Demo accounts. No plaintext credential lives in the repository.
  DEMO_MANAGER_PASSWORD: z.string().min(6).optional(),
  PARTNER_DEMO_API_KEY: z.string().min(16).optional(),
  PARTNER_WEBHOOK_SECRET: z.string().min(16).optional(),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const errDetails = JSON.stringify(parsed.error.flatten().fieldErrors);
  if (isVercel) {
    throw new Error(`Invalid environment configuration: ${errDetails}`);
  }
  console.error('Invalid environment configuration:', errDetails);
  process.exit(1);
}

export const config = {
  ...parsed.data,
  isVercel,
  rootDir,
  sqliteAbsPath:
    parsed.data.SQLITE_PATH === ':memory:' || path.isAbsolute(parsed.data.SQLITE_PATH)
      ? parsed.data.SQLITE_PATH
      : path.resolve(rootDir, parsed.data.SQLITE_PATH),
};
