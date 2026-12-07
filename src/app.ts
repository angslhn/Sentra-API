import cors from 'cors';
import express from 'express';
import helmet from 'helmet';

import { env } from '@/config/env.js';
import { ResponseError } from '@/helpers/response-error.js';
import { buildSuccess } from '@/helpers/response.js';
import { globalError } from '@/middlewares/global-error.js';
import authRouter from '@/routes/auth.route.js';

import type { NextFunction, Request, Response } from 'express';

/** Batas ukuran body request; payload telemetri per jendela jauh di bawah ini. */
const JSON_BODY_LIMIT = '64kb';

/**
 * Pemeriksaan liveness untuk monitoring. Sengaja tidak menyentuh database
 * supaya tidak ikut gagal saat database sedang lambat/restart.
 *
 * @param _req - request (tidak dipakai).
 * @param res - response.
 * @returns tidak ada.
 */
const healthCheck = (_req: Request, res: Response): void => {
  res.status(200).json(buildSuccess('OK', 'Server berjalan.'));
};

/**
 * Meneruskan request yang tidak cocok dengan route mana pun ke error handler
 * global sebagai 404, supaya bentuk response tetap seragam.
 *
 * @param _req - request (tidak dipakai).
 * @param _res - response (tidak dipakai).
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
const notFound = (_req: Request, _res: Response, next: NextFunction): void => {
  next(new ResponseError(404, 'Tidak Ditemukan', 'Endpoint tidak ditemukan.'));
};

export const app = express();

// InstaBox mempublikasikan aplikasi lewat satu reverse proxy. Di production,
// percayai satu hop supaya `req.ip` (dan rate limit) memakai IP asli client.
if (env.isProduction) app.set('trust proxy', 1);

app.disable('x-powered-by');

app.use(
  helmet({
    // Dashboard dilayani dari origin berbeda; CORS di bawah yang membatasi.
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  }),
);

app.use(
  cors({
    // Array = hanya origin terdaftar yang diizinkan; false = CORS dimatikan.
    origin: env.corsOrigins.length > 0 ? env.corsOrigins : false,
    methods: ['GET', 'HEAD', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Accept',
      'Authorization',
      'Content-Type',
      'X-Dashboard-Id',
      'X-Device-Id',
      'X-Device-Secret',
    ],
    credentials: false,
    maxAge: 600,
  }),
);

app.use(express.json({ limit: JSON_BODY_LIMIT }));

app.get('/health', healthCheck);

app.use('/api/auth', authRouter);

app.use(notFound);
app.use(globalError);
