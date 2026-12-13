import { signWebhook } from '../crypto/tokenVault.js';
import { db, logEvent } from '../db/database.js';

const MAX_ATTEMPTS = 3;
const TIMEOUT_MS = 3000;
const BACKOFF_MS = 400;

export interface WebhookJob {
  platformId: string;
  bookingId: string;
  url: string;
  secret: string;
  event: string;
  body: Record<string, unknown>;
}

async function postSigned(job: WebhookJob, rawBody: string): Promise<number> {
  const ts = Math.floor(Date.now() / 1000);
  try {
    const res = await fetch(job.url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-GARIS-Timestamp': String(ts),
        'X-GARIS-Signature': signWebhook(job.secret, ts, rawBody),
      },
      body: rawBody,
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    return res.status;
  } catch {
    return 0; // no response
  }
}

async function deliverOne(job: WebhookJob) {
  const rawBody = JSON.stringify(job.body);
  let status = 0;
  let attempt = 0;
  while (attempt < MAX_ATTEMPTS && !(status >= 200 && status < 300)) {
    attempt += 1;
    if (attempt > 1) await new Promise((r) => setTimeout(r, BACKOFF_MS * attempt));
    status = await postSigned(job, rawBody);
  }

  // The reread link is a bearer secret: keep it out of the delivery log
  const { reread_url: _secretLink, ...logged } = job.body;
  db.prepare(
    `INSERT INTO webhook_deliveries (platform_id, booking_id, event, payload, attempt, http_status, sent_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`
  ).run(job.platformId, job.bookingId, job.event, JSON.stringify(logged), attempt, status, new Date().toISOString());

  logEvent('EVT-07', status >= 200 && status < 300 ? 'webhook_delivered' : 'webhook_failed', {
    booking_id: job.bookingId,
    attempt,
    http_status: status,
  });
}

export async function deliverWebhooks(jobs: WebhookJob[]) {
  await Promise.allSettled(jobs.map(deliverOne));
}
