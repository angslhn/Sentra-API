import { ResponseError } from '@/helpers/response-error.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Handler saat rate limit terlampaui. Melempar 429 lewat error handler global
 * supaya bentuk response seragam dengan error lain, bukan pesan bawaan library.
 *
 * @param _req - request (tidak dipakai).
 * @param _res - response (tidak dipakai).
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const rateLimitHandler = (_req: Request, _res: Response, next: NextFunction): void => {
  next(
    new ResponseError(429, 'Terlalu Banyak Request', 'Terlalu banyak percobaan. Coba lagi nanti.'),
  );
};
