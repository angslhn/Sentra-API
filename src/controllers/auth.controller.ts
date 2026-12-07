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

/**
 * Mengubah kata sandi pengguna yang sedang masuk. Kata sandi saat ini wajib
 * cocok; kata sandi baru harus diulang pada `confirmPassword`.
 *
 * @param req - request; body berisi `currentPassword`, `newPassword`,
 *   `confirmPassword`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const changePassword = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = requireUser(req);
    const input = AuthValidator.validateChangePassword(req.body);

    await AuthService.changePassword(user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Kata sandi berhasil diubah.'));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Membuat ulang kode recovery pengguna yang sedang masuk. Kode baru
 * dikembalikan sekali; kode lama otomatis tidak berlaku.
 *
 * @param req - request; body berisi `currentPassword`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const regenerateRecoveryCode = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = requireUser(req);
    const input = AuthValidator.validateRegenerateRecoveryCode(req.body);

    const result = await AuthService.regenerateRecoveryCode(user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res
      .status(200)
      .json(
        buildSuccess(
          'Berhasil',
          'Kode recovery baru dibuat. Simpan kode ini; kode lama tidak berlaku lagi.',
          result,
        ),
      );
  } catch (err: unknown) {
    next(err);
  }
};
