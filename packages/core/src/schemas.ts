import { z } from 'zod';

export const cekIzinRequestSchema = z.object({
  volcano_code: z.string().min(2).max(8),
  route_id: z.string().min(2).max(64),
  climb_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  booking_id: z.string().min(1).max(64).optional(),
});

export const confirmBookingSchema = z.object({
  volcano_code: z.string().min(2).max(8),
  route_id: z.string().min(2).max(64),
  climb_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  party_size: z.number().int().min(1).max(50).default(1),
  version_id: z.string().min(1),
  permit_post_id: z.string().min(1),
  is_sample: z.boolean().default(true),
});

export const managerLoginSchema = z.object({
  email: z.string().email(),
  password: z.string().min(6).max(128),
});

export const managerAckSchema = z
  .object({
    route_id: z.string().min(2).max(64),
    version_id: z.string().min(1),
    limit_id: z.string().min(1),
    loaded_ack_id: z.string().nullable().optional(),
    decision: z.enum(['keep', 'earlier', 'close', 'override']),
    permit_post_id: z.string().nullable().optional(),
    reason: z.string().max(1000).default(''),
    confirm_count: z.number().int().min(0).optional(),
    is_public: z.boolean().optional(),
    confirm_public: z.boolean().optional(),
  })
  .superRefine((data, ctx) => {
    if ((data.decision === 'earlier' || data.decision === 'close') && data.reason.trim().length < 20) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['reason'],
        message: 'Alasan minimal 20 karakter.',
      });
    }
    if (data.decision === 'override') {
      if (data.reason.trim().length < 50) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['reason'],
          message: 'Alasan publik minimal 50 karakter.',
        });
      }
      if (!data.permit_post_id) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['permit_post_id'],
          message: 'Pilih pos yang boleh dicapai.',
        });
      }
      if (data.is_public !== true || data.confirm_public !== true) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['confirm_public'],
          message: 'Konfirmasi publik wajib disetujui.',
        });
      }
    }
  });

export const rereadResponseSchema = z.object({
  response: z.enum(['accept', 'cancel']),
});
