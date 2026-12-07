import jwt from 'jsonwebtoken';

import { env } from '@/config/env.js';
import { ResponseError } from '@/helpers/response-error.js';

import type { AuthUser } from '@/@types/globals.js';

/**
 * Umur access token. Belum ada refresh token, jadi 12 jam adalah kompromi
 * demo; perpendek bila alur refresh token ditambahkan.
 */
const ACCESS_TOKEN_TTL_SECONDS = 12 * 60 * 60;

/** Algoritma dikunci, baik saat menandatangani maupun memverifikasi. */
const ALGORITHM = 'HS256';

/**
 * Menandatangani access token yang hanya berisi identitas inti pengguna
 * (`sub`), sesuai SOUL.md poin 8.
 *
 * @param userId - ID pengguna.
 * @returns JWT bertanda tangan.
 */
export const signAccessToken = (userId: string): string =>
  jwt.sign({}, env.jwtSecret, {
    subject: userId,
    expiresIn: ACCESS_TOKEN_TTL_SECONDS,
    algorithm: ALGORITHM,
  });

/**
 * Memverifikasi access token dan mengembalikan identitas di dalamnya.
 * Algoritma dikunci supaya token dengan algoritma lain tidak lolos verifikasi.
 *
 * @param token - JWT dari header `Authorization`.
 * @param secret - secret penanda tangan (dari `config/env.ts`, bukan hardcode).
 * @returns identitas pengguna.
 */
export const verifyAccessToken = (token: string, secret: string): AuthUser => {
  try {
    const payload = jwt.verify(token, secret, { algorithms: [ALGORITHM] });

    if (typeof payload === 'string' || typeof payload.sub !== 'string') {
      throw new ResponseError(401, 'Tidak Terautentikasi', 'Token tidak valid.');
    }

    return { id: payload.sub };
  } catch (err: unknown) {
    if (err instanceof ResponseError) throw err;

    throw new ResponseError(401, 'Tidak Terautentikasi', 'Token tidak valid atau kedaluwarsa.');
  }
};
