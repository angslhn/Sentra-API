import { requireUser } from '@/helpers/auth-user.js';
import { buildSuccess } from '@/helpers/response.js';

import * as AuthService from '@/services/auth.service.js';
import * as AuthValidator from '@/validators/auth.validator.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Mendaftarkan akun baru. Kode recovery dikembalikan sekali di response;
 * pengguna bertanggung jawab menyimpannya.
 *
 * @param req - request; body berisi `username` dan `password`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const signUp = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const input = AuthValidator.validateRegister(req.body);
    const result = await AuthService.signUp(input);

    res.set('Cache-Control', 'private, no-store');
    res
      .status(201)
      .json(
        buildSuccess(
          'Registrasi Berhasil',
          'Akun berhasil dibuat. Simpan kode recovery ini; kode tidak akan ditampilkan lagi.',
          result,
        ),
      );
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Memproses login dan mengembalikan access token.
 *
 * @param req - request; body berisi `username` dan `password`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const signIn = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const input = AuthValidator.validateSignIn(req.body);
    const result = await AuthService.signIn(input);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil Masuk', 'Login berhasil.', result));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil profil pengguna yang sedang masuk, sekaligus memvalidasi token.
 *
 * @param req - request; `req.user` diisi middleware `authorization`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const me = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const data = await AuthService.getCurrentUser(user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Profil berhasil diambil.', data));
  } catch (err: unknown) {
    next(err);
  }
};
