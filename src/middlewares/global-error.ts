import { logger } from '@/helpers/logger.js';
import { ResponseError } from '@/helpers/response-error.js';
import { buildError } from '@/helpers/response.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Error handler global. `ResponseError` dikirim apa adanya (status, judul,
 * pesan); error lain diubah menjadi 500 generik. Stack dan detail internal
 * hanya masuk log, tidak pernah ke response.
 *
 * @param err - error yang diteruskan controller/middleware lewat `next(err)`.
 * @param _req - request (tidak dipakai).
 * @param res - response.
 * @param next - handler bawaan Express bila response sudah terkirim sebagian.
 * @returns tidak ada.
 */
export const globalError = (
  err: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
): void => {
  // Bila header sudah terkirim, satu-satunya jalan aman adalah menyerahkan
  // ke handler bawaan Express; memanggil res.status() lagi akan melempar error.
  if (res.headersSent) {
    next(err);
    return;
  }

  if (err instanceof ResponseError) {
    // 4xx adalah kesalahan client yang wajar; hanya 5xx yang perlu jejak log.
    if (err.statusCode >= 500) logger.error('Request gagal.', err);

    res.status(err.statusCode).json(buildError(err.title, err.message));
    return;
  }

  logger.error('Kesalahan tak terduga.', err);

  res
    .status(500)
    .json(buildError('Kesalahan Server', 'Terjadi kesalahan pada server. Silakan coba lagi.'));
};
