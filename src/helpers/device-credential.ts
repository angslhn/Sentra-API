import { timingSafeEqual } from 'node:crypto';

import * as Generator from '@/utils/generator.js';
import * as Hash from '@/utils/hash.js';

/**
 * Membuat `DEVICE_ID` publik unik, sesuai pola `devices_id_format`.
 *
 * @returns ID perangkat baru.
 */
export const generateDeviceId = (): string => `dev_${Generator.randomHex(8)}`;

/**
 * Membuat `DASHBOARD_SECRET_KEY` acak 256-bit. Nilai asli hanya ditampilkan
 * sekali saat perangkat dibuat atau secret dirotasi.
 *
 * @returns secret perangkat baru.
 */
export const generateDeviceSecret = (): string => Generator.randomHex(32);

/**
 * Menghitung hash deterministik secret perangkat. Hash SHA-256 dipakai supaya
 * bisa dicari lewat indeks unik, berbeda dari hash kata sandi yang adaptif.
 *
 * @param secret - secret mentah dari header perangkat.
 * @returns hash hex yang disimpan di kolom `dashboard_secret_hash`.
 */
export const hashDeviceSecret = (secret: string): string => Hash.sha256Hex(secret);

/**
 * Membandingkan hash secret dengan waktu konstan. Panjang hash selalu sama
 * (SHA-256 hex), tetapi panjang berbeda tetap ditolak tanpa memanggil
 * `timingSafeEqual` yang melempar error untuk buffer berbeda panjang.
 *
 * @param provided - hash dari secret yang dikirim perangkat.
 * @param stored - hash yang tersimpan di database.
 * @returns `true` bila cocok.
 */
export const secretsMatch = (provided: string, stored: string): boolean => {
  const providedBuffer = Buffer.from(provided, 'utf8');
  const storedBuffer = Buffer.from(stored, 'utf8');

  if (providedBuffer.length !== storedBuffer.length) return false;

  return timingSafeEqual(providedBuffer, storedBuffer);
};
