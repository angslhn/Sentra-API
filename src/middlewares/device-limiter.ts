import { ipKeyGenerator, rateLimit } from 'express-rate-limit';

import { rateLimitHandler } from '@/middlewares/rate-limit-handler.js';

import type { Request } from 'express';

/** Jendela hitung: 15 menit. */
const WINDOW_MS = 15 * 60 * 1000;

/**
 * Mengambil `X-Device-Id` untuk kunci limiter per perangkat. Nilai ini publik,
 * jadi aman dipakai sebagai kunci.
 *
 * @param req - request.
 * @returns ID perangkat, atau string kosong.
 */
const deviceIdKey = (req: Request): string => req.header('x-device-id')?.trim() ?? '';

/**
 * Limiter kegagalan autentikasi perangkat per IP. Hanya request gagal yang
 * dihitung supaya telemetri rutin tidak memakan kuota.
 */
export const deviceIpFailureLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 40,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string => `device-ip:${ipKeyGenerator(req.ip ?? 'unknown')}`,
});

/**
 * Limiter kegagalan autentikasi perangkat per `DEVICE_ID`. Mencegah tebakan
 * secret ke satu perangkat dari banyak IP.
 */
export const deviceIdFailureLimiter = rateLimit({
  windowMs: WINDOW_MS,
  limit: 20,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skipSuccessfulRequests: true,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string =>
    `device:${deviceIdKey(req) || ipKeyGenerator(req.ip ?? 'unknown')}`,
});

/** Limiter volume telemetri per perangkat: 240 request per menit. */
export const deviceTrafficLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 240,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  handler: rateLimitHandler,
  keyGenerator: (req: Request): string =>
    `device-traffic:${deviceIdKey(req) || ipKeyGenerator(req.ip ?? 'unknown')}`,
});
