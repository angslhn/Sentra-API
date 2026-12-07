import { env } from '@/config/env.js';
import { ResponseError } from '@/helpers/response-error.js';
import { verifyAccessToken } from '@/lib/jwt.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Middleware autentikasi: mengisi `req.user` dari access token atau menolak
 * dengan 401. Hanya memverifikasi identitas; otorisasi resource ada di service.
 *
 * @param req - request.
 * @param _res - response (tidak dipakai).
 * @param next - lanjut ke handler berikutnya atau meneruskan error.
 * @returns tidak ada.
 */
export const authorization = (req: Request, _res: Response, next: NextFunction): void => {
  try {
    const header = req.header('authorization');
    const token = header?.startsWith('Bearer ') ? header.slice(7) : undefined;

    if (!token) {
      throw new ResponseError(401, 'Tidak Terautentikasi', 'Token tidak ditemukan.');
    }

    req.user = verifyAccessToken(token, env.jwtSecret);

    next();
  } catch (err: unknown) {
    next(err);
  }
};
