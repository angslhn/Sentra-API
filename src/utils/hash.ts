import { createHash } from 'node:crypto';

/**
 * Menghitung hash SHA-256 dalam bentuk hex. Deterministik, sehingga cocok
 * untuk nilai yang perlu dicari lewat indeks unik (mis. kode recovery).
 *
 * @param value - teks yang akan di-hash.
 * @returns hash SHA-256 hex.
 */
export const sha256Hex = (value: string): string =>
  createHash('sha256').update(value).digest('hex');
