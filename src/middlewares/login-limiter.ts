import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { rateLimitHandler } from '@/middlewares/rate-limit-handler.js';

import type { Request } from 'express';

/** Jendela hitung: 15 menit. */
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Mengambil username dari body untuk kunci limiter per akun. Body sudah diparse
 * `express.json` sebelum limiter berjalan.
 *
 * @param req - request.
 * @returns username ternormalisasi, atau string kosong bila tidak ada.
 */
const usernameKey = (req: Request): string => {
  const body = req.body as unknown;

  if (typeof body !== 'object' || body === null) return '';

  const username = (body as Record<string, unknown>)['username'];

  return typeof username === 'string' ? username.trim().toLowerCase() : '';
};

/**
 * Limiter per IP: mencegah brute force dari satu sumber. Hanya percobaan gagal
 * yang dihitung supaya login yang sah tidak memakan kuota.
 */
export const loginIpLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 30,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => ipKeyGenerator(req.ip ?? 'unknown'),
});

/**
 * Limiter per akun: mencegah tebakan kata sandi ke satu username dari banyak
 * IP. Bila username kosong, kunci kembali ke IP.
 */
export const loginAccountLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 10,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string =>
    `user:${usernameKey(req) || ipKeyGenerator(req.ip ?? 'unknown')}`,
});
