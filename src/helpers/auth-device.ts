import { ResponseError } from '@/helpers/response-error.js';

import type { AuthenticatedDevice } from '@/@types/globals.js';
import type { Request } from 'express';

/**
 * Mengambil konteks perangkat dari `req.device` (hasil middleware autentikasi
 * perangkat). Identitas perangkat tidak pernah diambil dari body request.
 *
 * @param req - request Express.
 * @returns perangkat yang sudah terautentikasi.
 */
export const requireDevice = (req: Request): AuthenticatedDevice => {
  if (!req.device) {
    throw new ResponseError(401, 'Tidak Terautentikasi', 'Autentikasi perangkat gagal.');
  }

  return req.device;
};
