import { pool } from '@/lib/pg.js';

import type { UserAuthData, UserData } from '@/@types/globals.js';

/** Kolom publik: aman dipakai untuk membentuk response. */
const PUBLIC_COLUMNS = 'id, id_dashboard, username, last_login_at, created_at, updated_at';

/** Kolom publik + hash: hanya untuk alur autentikasi, jangan dikirim ke client. */
const AUTH_COLUMNS = `${PUBLIC_COLUMNS}, password_hash, recovery_code_hash`;

/**
 * Mengambil akun berdasarkan username (sudah dinormalisasi), termasuk hash
 * kata sandi dan kode recovery untuk keperluan autentikasi.
 *
 * @param username - username ternormalisasi.
 * @returns baris akun lengkap, atau `undefined` bila tidak ada.
 */
export const findByUsername = async (username: string): Promise<UserAuthData | undefined> => {
  const result = await pool.query<UserAuthData>(
    `
      SELECT ${AUTH_COLUMNS}
        FROM users
      WHERE username = $1
    `,
    [username],
  );

  return result.rows[0];
};

/**
 * Mengambil akun berdasarkan ID termasuk kolom rahasia, untuk aksi yang
 * memverifikasi kata sandi saat ini.
 *
 * @param id - ID pengguna.
 * @returns baris akun lengkap, atau `undefined` bila tidak ada.
 */
export const findAuthById = async (id: string): Promise<UserAuthData | undefined> => {
  const result = await pool.query<UserAuthData>(
    `
      SELECT ${AUTH_COLUMNS}
        FROM users
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0];
};

/**
 * Mengambil akun berdasarkan ID tanpa kolom rahasia.
 *
 * @param id - ID pengguna.
 * @returns baris akun publik, atau `undefined` bila tidak ada.
 */
export const findById = async (id: string): Promise<UserData | undefined> => {
  const result = await pool.query<UserData>(
    `
      SELECT ${PUBLIC_COLUMNS}
        FROM users
      WHERE id = $1
    `,
    [id],
  );

  return result.rows[0];
};

/**
 * Menambah akun baru. Nilai `id_dashboard`, hash kata sandi, dan hash kode
 * recovery dibuat pemanggil (service), bukan dari client.
 *
 * @param data - data akun yang sudah disiapkan service.
 * @returns baris akun publik yang baru dibuat.
 */
export const insert = async (data: {
  id_dashboard: string;
  username: string;
  password_hash: string;
  recovery_code_hash: string;
}): Promise<UserData> => {
  const result = await pool.query<UserData>(
    `
      INSERT INTO users
        (
          id_dashboard,
          username,
          password_hash,
          recovery_code_hash
        )
      VALUES ($1, $2, $3, $4)
      RETURNING ${PUBLIC_COLUMNS}
    `,
    [data.id_dashboard, data.username, data.password_hash, data.recovery_code_hash],
  );

  const row = result.rows[0];

  if (!row) throw new Error('INSERT users tidak mengembalikan baris');

  return row;
};

/**
 * Memperbarui waktu login terakhir.
 *
 * @param id - ID pengguna.
 * @returns tidak ada.
 */
export const updateLastLoginAt = async (id: string): Promise<void> => {
  await pool.query(
    `
      UPDATE users
         SET last_login_at = now(),
             updated_at = now()
       WHERE id = $1
    `,
    [id],
  );
};

/**
 * Mengganti hash kata sandi.
 *
 * @param id - ID pengguna.
 * @param passwordHash - hash kata sandi baru.
 * @returns tidak ada.
 */
export const updatePasswordHash = async (id: string, passwordHash: string): Promise<void> => {
  await pool.query(
    `
      UPDATE users
         SET password_hash = $2,
             updated_at = now()
       WHERE id = $1
    `,
    [id, passwordHash],
  );
};

/**
 * Mengganti hash kode recovery. Kode lama otomatis tidak berlaku karena
 * hash-nya ditimpa.
 *
 * @param id - ID pengguna.
 * @param recoveryCodeHash - hash kode recovery baru.
 * @returns tidak ada.
 */
export const updateRecoveryCodeHash = async (
  id: string,
  recoveryCodeHash: string,
): Promise<void> => {
  await pool.query(
    `
      UPDATE users
         SET recovery_code_hash = $2,
             updated_at = now()
       WHERE id = $1
    `,
    [id, recoveryCodeHash],
  );
};
