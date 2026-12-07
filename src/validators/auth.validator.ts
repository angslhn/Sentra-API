import { ResponseError } from '@/helpers/response-error.js';

import * as UserInput from '@/validators/inputs/user.input.js';

import type {
  ChangePasswordInput,
  RegisterInput,
  RegenerateRecoveryCodeInput,
  SignInInput,
} from '@/@types/globals.js';

/**
 * Mengambil body mentah sebagai record tanpa mempercayai tipenya. Body yang
 * bukan objek diperlakukan sebagai objek kosong supaya validator field yang
 * sama tetap memberi pesan galat yang konsisten.
 *
 * @param body - `req.body` mentah.
 * @returns objek body, atau objek kosong bila bukan objek.
 */
const asRecord = (body: unknown): Record<string, unknown> =>
  typeof body === 'object' && body !== null ? (body as Record<string, unknown>) : {};

/**
 * Menormalkan username: trim lalu huruf kecil, sesuai aturan penyimpanan di
 * `schema.sql`.
 *
 * @param value - username mentah yang sudah lolos validasi.
 * @returns username ternormalisasi.
 */
const normalizeUsername = (value: string): string => value.trim().toLowerCase();

/**
 * Memvalidasi body registrasi dan hanya mengambil field yang diizinkan
 * (mencegah mass assignment).
 *
 * @param body - `req.body` mentah.
 * @returns input registrasi bersih.
 */
export const validateRegister = (body: unknown): RegisterInput => {
  const source = asRecord(body);

  const error =
    UserInput.validateUsername(source['username']) ??
    UserInput.validatePassword(source['password']);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return {
    username: normalizeUsername(String(source['username'])),
    password: String(source['password']),
  };
};

/**
 * Memvalidasi body login. Tidak membeberkan aturan format username; cukup
 * memastikan kedua field terisi sebagai teks.
 *
 * @param body - `req.body` mentah.
 * @returns input login bersih.
 */
export const validateSignIn = (body: unknown): SignInInput => {
  const source = asRecord(body);
  const username = source['username'];
  const password = source['password'];

  if (
    typeof username !== 'string' ||
    username.trim().length === 0 ||
    typeof password !== 'string' ||
    password.length === 0
  ) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Username dan kata sandi wajib diisi.');
  }

  return {
    username: normalizeUsername(username),
    password,
  };
};

/**
 * Memvalidasi body ubah kata sandi: kata sandi saat ini wajib, kata sandi baru
 * mengikuti aturan panjang, dan konfirmasi harus sama.
 *
 * @param body - `req.body` mentah.
 * @returns input ubah kata sandi bersih.
 */
export const validateChangePassword = (body: unknown): ChangePasswordInput => {
  const source = asRecord(body);
  const currentPassword = source['currentPassword'];
  const newPassword = source['newPassword'];
  const confirmPassword = source['confirmPassword'];

  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Kata sandi saat ini wajib diisi.');
  }

  const error = UserInput.validatePassword(newPassword);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  if (typeof newPassword !== 'string' || confirmPassword !== newPassword) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Konfirmasi kata sandi tidak cocok.');
  }

  return { currentPassword, newPassword };
};

/**
 * Memvalidasi body regenerasi kode recovery. Hanya kata sandi saat ini yang
 * dibutuhkan; kode baru dibuat server.
 *
 * @param body - `req.body` mentah.
 * @returns input regenerasi bersih.
 */
export const validateRegenerateRecoveryCode = (body: unknown): RegenerateRecoveryCodeInput => {
  const source = asRecord(body);
  const currentPassword = source['currentPassword'];

  if (typeof currentPassword !== 'string' || currentPassword.length === 0) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Kata sandi saat ini wajib diisi.');
  }

  return { currentPassword };
};
