import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { z } from 'zod';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..', '..', '..');

dotenv.config({ path: path.join(rootDir, '.env') });

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(3001),
  MAGMA_BASE_URL: z.string().url().default('https://vsi.esdm.go.id/data'),
  MAGMA_APP_ID: z.string().min(1, 'MAGMA_APP_ID is required'),
  MAGMA_SECRET_KEY: z.string().min(1, 'MAGMA_SECRET_KEY is required'),
  JWT_SECRET: z.string().min(16, 'JWT_SECRET must be at least 16 chars'),
  WEBHOOK_SECRET: z.string().min(16, 'WEBHOOK_SECRET must be at least 16 chars'),
  CORS_ORIGIN: z.string().default('http://localhost:5173'),
  DEMO_MANAGER_PASSWORD: z.string().min(6).default('CondingGaris2026!'),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error('Invalid environment configuration:', parsed.error.flatten().fieldErrors);
  process.exit(1);
}

export const config = {
  ...parsed.data,
  rootDir,
  dataDir: path.join(rootDir, 'data'),
};
