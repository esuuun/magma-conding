import crypto from 'node:crypto';
import { Router } from 'express';
import rateLimit from 'express-rate-limit';
import { z } from 'zod';
import { createBooking } from '../services/bookingService.js';
import { sendBookingError } from './cekIzin.js';

/**
 * Backend of the sample booking page. It stands in for a partner platform's own server,
 * so no partner API key ever reaches the browser. Bookings are always marked as samples.
 */
export const demoRouter = Router();

const demoBookingSchema = z.object({
  route_id: z.string().min(2).max(64),
  climb_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  party_size: z.number().int().min(1).max(10),
  version_id: z.string().min(1).max(64),
  permit_post_id: z.string().min(1).max(64),
});

const demoLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 10,
  handler: (_req, res) => {
    res.status(429).json({ error: { code: 'RATE_LIMITED', message: 'Terlalu banyak pesanan contoh. Coba lagi 1 menit.' } });
  },
});

demoRouter.post('/bookings', demoLimiter, (req, res) => {
  const parsed = demoBookingSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: { code: 'VALIDATION', message: 'Data pemesanan tidak valid.' } });
    return;
  }
  try {
    res.status(201).json(
      createBooking({
        platformId: 'contoh-booking',
        externalId: `CB-${crypto.randomInt(100000, 999999)}`,
        routeId: parsed.data.route_id,
        climbDate: parsed.data.climb_date,
        partySize: parsed.data.party_size,
        versionId: parsed.data.version_id,
        permitPostId: parsed.data.permit_post_id,
        isSample: true,
      })
    );
  } catch (err) {
    sendBookingError(res, err);
  }
});
