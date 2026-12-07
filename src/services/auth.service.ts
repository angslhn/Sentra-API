import * as Credential from '@/helpers/credential.js';
import { ResponseError } from '@/helpers/response-error.js';

import * as Jwt from '@/lib/jwt.js';
import * as Password from '@/lib/password.js';
import * as UserQuery from '@/queries/user.js';
import * as Datetime from '@/utils/datetime.js';

import type {
  ChangePasswordInput,
  RegisterInput,
  RegenerateRecoveryCodeInput,
  SignInInput,
  UserData,
} from '@/@types/globals.js';

/**
 * Hash dummy dengan format yang sama seperti hash asli. Dipakai saat username
 * tidak ditemukan supaya verifikasi tetap berjalan dan waktu respons tidak
 * membocorkan apakah username terdaftar (anti-enumerasi).
 */
const DUMMY_PASSWORD_HASH =
  'scrypt$16384$8$1$86e2ceb15766cde67a784ae8a3b65513$e322689180a59e536f86555288a1eae3682aa37209ef59dc548f7f8f938a28ce1b4a5827747556d86db0cb906611b00a8d562b2e897e98f2b99e8583740e6d5b';

/** Bentuk akun yang dikirim ke response: waktu sebagai ISO string UTC. */
export type UserResponse = {
  id: string;
  id_dashboard: string;
  username: string;
  last_login_at: string | null;
  created_at: string;
  updated_at: string;
};

/** Hasil registrasi: akun publik dan kode recovery yang hanya tampil sekali. */
export type SignUpResult = {
  user: UserResponse;
  recoveryCode: string;
};

/** Hasil login: akun publik dan access token. */
export type SignInResult = {
  user: UserResponse;
  accessToken: string;
};

/** Bentuk error PostgreSQL untuk deteksi pelanggaran constraint unik. */
interface UniqueViolation {
  code?: unknown;
  constraint?: unknown;
}

/**
 * Memeriksa apakah error berasal dari pelanggaran unik username. Hanya konflik
 * username yang dipetakan ke 409; konflik lain dibiarkan menjadi 500.
 *
 * @param err - error dari query.
 * @returns `true` bila username sudah terdaftar.
 */
const isUsernameConflict = (err: unknown): boolean => {
  if (typeof err !== 'object' || err === null) return false;

  const candidate = err as UniqueViolation;

  return candidate.code === '23505' && candidate.constraint === 'users_username_key';
};

/**
 * Mengubah baris akun menjadi bentuk response. Field dipilih eksplisit supaya
 * hash kata sandi/kode recovery tidak pernah ikut terkirim.
 *
 * @param row - baris akun dari query.
 * @returns akun dengan waktu ISO string UTC.
 */
const toUserResponse = (row: UserData): UserResponse => ({
  id: row.id,
  id_dashboard: row.id_dashboard,
  username: row.username,
  last_login_at: Datetime.toIsoUtcOrNull(row.last_login_at),
  created_at: Datetime.toIsoUtc(row.created_at),
  updated_at: Datetime.toIsoUtc(row.updated_at),
});

/**
 * Mendaftarkan akun baru. ID dashboard, hash kata sandi, dan hash kode recovery
 * dibuat di server; client hanya mengirim username dan kata sandi.
 *
 * @param input - input registrasi yang sudah divalidasi.
 * @returns akun publik dan kode recovery asli (hanya sekali).
 */
export const signUp = async (input: RegisterInput): Promise<SignUpResult> => {
  const recoveryCode = Credential.generateRecoveryCode();
  const passwordHash = await Password.hashPassword(input.password);
  const recoveryCodeHash = Credential.hashRecoveryCode(recoveryCode);

  try {
    const user = await UserQuery.insert({
      id_dashboard: Credential.generateDashboardId(),
      username: input.username,
      password_hash: passwordHash,
      recovery_code_hash: recoveryCodeHash,
    });

    return { user: toUserResponse(user), recoveryCode };
  } catch (err: unknown) {
    if (isUsernameConflict(err)) {
      throw new ResponseError(
        409,
        'Registrasi Gagal',
        'Username tidak dapat digunakan. Coba username lain.',
      );
    }

    throw err;
  }
};

/**
 * Memproses login. Pesan gagal disamakan untuk username tidak ada maupun kata
 * sandi salah, dan verifikasi tetap dijalankan pada username yang tidak ada
 * agar waktu respons tidak membocorkan keberadaan akun.
 *
 * @param input - input login yang sudah divalidasi.
 * @returns akun publik dan access token.
 */
export const signIn = async (input: SignInInput): Promise<SignInResult> => {
  const user = await UserQuery.findByUsername(input.username);
  const passwordHash = user?.password_hash ?? DUMMY_PASSWORD_HASH;
  const passwordValid = await Password.verifyPassword(input.password, passwordHash);

  if (!user || !passwordValid) {
    throw new ResponseError(401, 'Tidak Terautentikasi', 'Username atau kata sandi salah.');
  }

  await UserQuery.updateLastLoginAt(user.id);

  const refreshed = (await UserQuery.findById(user.id)) ?? user;

  return {
    user: toUserResponse(refreshed),
    accessToken: Jwt.signAccessToken(user.id),
  };
};

/**
 * Mengambil profil pengguna yang sedang masuk. Dipakai untuk memvalidasi token
 * dan memberi dashboard data akun awal.
 *
 * @param userId - ID pengguna dari sesi.
 * @returns akun publik.
 */
export const getCurrentUser = async (userId: string): Promise<UserResponse> => {
  const user = await UserQuery.findById(userId);

  if (!user) {
    throw new ResponseError(
      401,
      'Tidak Terautentikasi',
      'Sesi tidak valid. Silakan masuk kembali.',
    );
  }

  return toUserResponse(user);
};

/**
 * Memastikan kata sandi saat ini cocok sebelum aksi sensitif (ubah kata sandi,
 * regenerasi kode recovery). Akun yang tokennya valid tetapi sudah tidak ada
 * diperlakukan sebagai sesi tidak valid.
 *
 * @param userId - ID pengguna dari sesi.
 * @param currentPassword - kata sandi saat ini dari client.
 * @returns tidak ada.
 */
const verifyCurrentPassword = async (userId: string, currentPassword: string): Promise<void> => {
  const user = await UserQuery.findAuthById(userId);

  if (!user) {
    throw new ResponseError(
      401,
      'Tidak Terautentikasi',
      'Sesi tidak valid. Silakan masuk kembali.',
    );
  }

  const valid = await Password.verifyPassword(currentPassword, user.password_hash);

  if (!valid) {
    throw new ResponseError(400, 'Kata Sandi Salah', 'Kata sandi saat ini tidak cocok.');
  }
};

/**
 * Mengubah kata sandi setelah memverifikasi kata sandi saat ini. Token yang
 * sudah beredar belum dicabut (belum ada mekanisme revoke); kata sandi baru
 * berlaku untuk login berikutnya.
 *
 * @param userId - ID pengguna dari sesi.
 * @param input - kata sandi saat ini dan kata sandi baru.
 * @returns tidak ada.
 */
export const changePassword = async (userId: string, input: ChangePasswordInput): Promise<void> => {
  await verifyCurrentPassword(userId, input.currentPassword);

  const passwordHash = await Password.hashPassword(input.newPassword);

  await UserQuery.updatePasswordHash(userId, passwordHash);
};

/**
 * Membuat ulang kode recovery setelah memverifikasi kata sandi saat ini. Kode
 * lama otomatis tidak berlaku karena hash-nya ditimpa.
 *
 * @param userId - ID pengguna dari sesi.
 * @param input - kata sandi saat ini.
 * @returns kode recovery baru (hanya ditampilkan sekali).
 */
export const regenerateRecoveryCode = async (
  userId: string,
  input: RegenerateRecoveryCodeInput,
): Promise<{ recoveryCode: string }> => {
  await verifyCurrentPassword(userId, input.currentPassword);

  const recoveryCode = Credential.generateRecoveryCode();

  await UserQuery.updateRecoveryCodeHash(userId, Credential.hashRecoveryCode(recoveryCode));

  return { recoveryCode };
};
