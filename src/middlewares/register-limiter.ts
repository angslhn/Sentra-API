import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { rateLimitHandler } from '@/middlewares/rate-limit-handler.js';

import type { Request } from 'express';

/**
 * Limiter registrasi: membatasi pembuatan akun per IP. Semua request dihitung
 * (bukan hanya yang gagal) untuk mencegah pembuatan akun massal.
 */
export const registerLimiter = rateLimit({
  windowMs: 60 * 60 * 1000,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => ipKeyGenerator(req.ip ?? 'unknown'),
});
