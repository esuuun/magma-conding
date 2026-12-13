// Logs in to MAGMA ONCE and prints the token for MAGMA_CACHED_TOKEN (serverless deployments).
// Limit is one login per hour (Ketentuan Teknis §3.2). Never commit or share the output.
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';

dotenv.config({ path: path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '.env') });
const { MAGMA_BASE_URL = 'https://vsi.esdm.go.id/data', MAGMA_APP_ID, MAGMA_SECRET_KEY } = process.env;
if (!MAGMA_APP_ID || !MAGMA_SECRET_KEY) {
  console.error('Isi MAGMA_APP_ID dan MAGMA_SECRET_KEY di .env dulu.');
  process.exit(1);
}

const url = new URL(`${MAGMA_BASE_URL}/api/login/stakeholder`);
url.searchParams.set('app_id', MAGMA_APP_ID);
url.searchParams.set('secret_key', MAGMA_SECRET_KEY);
const res = await fetch(url, { method: 'POST' });
if (!res.ok) {
  console.error(`Login gagal (HTTP ${res.status}). Jangan diulang lebih dari sekali per jam.`);
  process.exit(1);
}
const { token, expired_at: magmaExpiredAt } = await res.json();
// MAGMA's expired_at can be earlier than the token's real expiry; prefer the JWT exp claim.
let expiredAt = magmaExpiredAt;
try {
  const { exp } = JSON.parse(Buffer.from(token.split('.')[1], 'base64url').toString('utf8'));
  if (typeof exp === 'number') expiredAt = new Date(exp * 1000).toISOString();
} catch {}
console.log(`MAGMA_CACHED_TOKEN=${token}`);
console.log(`MAGMA_CACHED_TOKEN_EXPIRES_AT=${expiredAt ?? ''}`);
