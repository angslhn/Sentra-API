/**
 * Identitas pengguna hasil decode JWT. Hanya identitas inti; konteks yang bisa
 * berubah diresolusi ulang dari database tiap request (SOUL.md poin 8).
 */
export interface AuthUser {
  id: string;
}

declare global {
  // Express hanya mengekspos `Request` lewat namespace global; augmentasi
  // tidak bisa ditulis dengan sintaks modul biasa.
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      /** Diisi middleware `authorization.ts`. Kosong pada route publik. */
      user?: AuthUser;
    }
  }
}

/**
 * Baris tabel `users` tanpa kolom rahasia. Aman dipakai untuk membentuk
 * response karena tidak memuat hash kata sandi maupun kode recovery.
 */
export type UserData = {
  id: string;
  id_dashboard: string;
  username: string;
  last_login_at: Date | null;
  created_at: Date;
  updated_at: Date;
};

/**
 * Baris `users` lengkap termasuk kolom hash. Hanya untuk alur autentikasi;
 * jangan pernah dikirim apa adanya ke response atau log.
 */
export type UserAuthData = UserData & {
  password_hash: string;
  recovery_code_hash: string;
};

/** Input registrasi yang sudah divalidasi dan dinormalisasi. */
export type RegisterInput = {
  username: string;
  password: string;
};

/** Input login yang sudah divalidasi dan dinormalisasi. */
export type SignInInput = {
  username: string;
  password: string;
};

/** Input ubah kata sandi yang sudah divalidasi. */
export type ChangePasswordInput = {
  currentPassword: string;
  newPassword: string;
};

/** Input regenerasi kode recovery yang sudah divalidasi. */
export type RegenerateRecoveryCodeInput = {
  currentPassword: string;
};
