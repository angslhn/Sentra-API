import { logger } from '@/helpers/logger.js';
import { ResponseError } from '@/helpers/response-error.js';
import { buildError } from '@/helpers/response.js';

import type { NextFunction, Request, Response } from 'express';

/** Error dari Express/body parser yang membawa status HTTP pada propertinya. */
interface HttpError extends Error {
  status?: number;
  statusCode?: number;
}

/** Status 4xx dari body parser dan pesan generik yang aman ditampilkan. */
const CLIENT_ERROR_RESPONSES: Record<number, { title: string; message: string }> = {
  400: { title: 'Input Tidak Valid', message: 'Body request tidak valid.' },
  413: { title: 'Payload Terlalu Besar', message: 'Body request melebihi batas ukuran.' },
  415: { title: 'Tipe Konten Tidak Didukung', message: 'Gunakan Content-Type application/json.' },
};

/** Pesan cadangan untuk error 4xx lain yang tidak punya pemetaan khusus. */
const DEFAULT_CLIENT_ERROR = {
  title: 'Request Tidak Valid',
  message: 'Request tidak dapat diproses.',
};

/**
 * Mengambil status 4xx dari error Express/body parser (mis. JSON tidak valid
 * atau body terlalu besar). Status 5xx dan error tanpa status tidak diambil
 * supaya pesan internal tidak ikut keluar.
 *
 * @param err - error yang diterima.
 * @returns status 4xx, atau `undefined` bila bukan error client yang dikenal.
 */
const getClientErrorStatus = (err: unknown): number | undefined => {
  if (!(err instanceof Error)) return undefined;

  const candidate = err as HttpError;
  const status = candidate.status ?? candidate.statusCode;

  if (typeof status !== 'number' || !Number.isInteger(status)) return undefined;
  if (status < 400 || status >= 500) return undefined;

  return status;
};

/**
 * Error handler global. `ResponseError` dikirim apa adanya (status, judul,
 * pesan); error 4xx dari body parser dipetakan ke pesan generik; error lain
 * diubah menjadi 500 generik. Stack dan detail internal hanya masuk log,
 * tidak pernah ke response.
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

  const clientStatus = getClientErrorStatus(err);

  if (clientStatus !== undefined) {
    const body = CLIENT_ERROR_RESPONSES[clientStatus] ?? DEFAULT_CLIENT_ERROR;

    res.status(clientStatus).json(buildError(body.title, body.message));
    return;
  }

  logger.error('Kesalahan tak terduga.', err);

  res
    .status(500)
    .json(buildError('Kesalahan Server', 'Terjadi kesalahan pada server. Silakan coba lagi.'));
};
