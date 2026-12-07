import { ResponseError } from '@/helpers/response-error.js';

import type { AuthUser } from '@/@types/globals.js';
import type { Request } from 'express';

/**
 * Mengambil identitas pengguna dari `req.user` (hasil middleware autentikasi).
 * Identitas tidak pernah diambil dari body/query/params, sehingga client tidak
 * bisa memalsukan pemilik resource lewat payload.
 *
 * @param req - request Express.
 * @returns identitas pengguna yang sudah terautentikasi.
 */
export const requireUser = (req: Request): AuthUser => {
  if (!req.user) {
    throw new ResponseError(
      401,
      'Tidak Terautentikasi',
      'Sesi tidak valid. Silakan masuk kembali.',
    );
  }

  return req.user;
};
