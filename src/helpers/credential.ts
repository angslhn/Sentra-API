import * as Generator from '@/utils/generator.js';
import * as Hash from '@/utils/hash.js';

/**
 * Membuat ID dashboard publik (`dash_` + 16 hex), sesuai pola
 * `users_id_dashboard_format` di `schema.sql`.
 *
 * @returns ID dashboard baru.
 */
export const generateDashboardId = (): string => `dash_${Generator.randomHex(8)}`;

/**
 * Membuat kode recovery acak 128-bit (32 karakter hex). Nilai asli hanya
 * ditampilkan sekali; yang disimpan adalah hash-nya.
 *
 * @returns kode recovery baru.
 */
export const generateRecoveryCode = (): string => Generator.randomHex(16);

/**
 * Menghitung hash SHA-256 kode recovery. Deterministik supaya bisa dicari,
 * tanpa menyimpan nilai aslinya.
 *
 * @param code - kode recovery mentah.
 * @returns hash hex yang disimpan di kolom `recovery_code_hash`.
 */
export const hashRecoveryCode = (code: string): string => Hash.sha256Hex(code);
