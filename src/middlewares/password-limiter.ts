import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { rateLimitHandler } from '@/middlewares/rate-limit-handler.js';

import type { Request } from 'express';

/** Jendela hitung: 15 menit. */
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Kunci limiter: per pengguna terautentikasi, fallback ke IP bila `req.user`
 * tidak ada. Limiter dipasang setelah `authorization`, jadi biasanya terisi.
 *
 * @param req - request.
 * @returns kunci unik.
 */
const userKey = (req: Request): string =>
  req.user?.id ?? `ip:${ipKeyGenerator(req.ip ?? 'unknown')}`;

/** Limiter ubah kata sandi: maksimal 5 percobaan per pengguna per 15 menit. */
export const passwordLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 5,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => `password:${userKey(req)}`,
});
