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

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  MAGMA_BASE_URL: z.string().url().default('https://vsi.esdm.go.id/data'),
  MAGMA_APP_ID: z.string().min(1),
  MAGMA_SECRET_KEY: z.string().min(1),
  MAGMA_CACHED_TOKEN: z.string().optional(),
  MAGMA_CACHED_TOKEN_EXPIRES_AT: z.string().optional(),
  TOKEN_ENC_KEY: z.string().length(64, 'TOKEN_ENC_KEY must be 64 hex chars (32 bytes)'),
  JWT_SECRET: z.string().min(16),
  SQLITE_PATH: z.string().default(isVercel ? '/tmp/garis.sqlite' : './data/garis.sqlite'),
  PUBLIC_BASE_URL: z.string().url().default(defaultPublicUrl),
  CORS_ORIGIN: z.string().default(isVercel ? '*' : 'http://localhost:5173'),
  POLL_VAR_S: z.coerce.number().int().positive().default(120),
  POLL_VEN_S: z.coerce.number().int().positive().default(120),
  POLL_STATUS_S: z.coerce.number().int().positive().default(300),
  POLL_VISUAL_S: z.coerce.number().int().positive().default(600),
  STALE_AFTER_S: z.coerce.number().int().positive().default(600),
  OVERRIDE_MIN_CHARS: z.coerce.number().int().positive().default(50),
  REASON_MIN_CHARS: z.coerce.number().int().positive().default(20),
  WMS_OVERLAY: z.string().default('false').transform((v) => v === 'true'),
  GA_REK_POINT_CHECK: z.string().default('false').transform((v) => v === 'true'),
  DEMO_MODE: z.string().default('true').transform((v) => v === 'true'),
  EMBED_WORKER: z.string().default(isVercel ? 'false' : 'true').transform((v) => v === 'true'),
  DEMO_MANAGER_PASSWORD: z.string().min(6).default('CondingGaris2026!'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  const errDetails = JSON.stringify(parsed.error.flatten().fieldErrors);
  if (isVercel) {
    throw new Error(`Invalid environment configuration: ${errDetails}`);
  }
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = {
  ...parsed.data,
  isVercel,
  rootDir,
  sqliteAbsPath: path.isAbsolute(parsed.data.SQLITE_PATH)
    ? parsed.data.SQLITE_PATH
    : path.resolve(rootDir, parsed.data.SQLITE_PATH),
};
