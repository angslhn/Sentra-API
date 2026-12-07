import { randomBytes } from 'node:crypto';

/**
 * Membuat string hex acak dari sejumlah byte entropi. Dipakai untuk ID dan
 * kode acak; bukan untuk kata sandi (gunakan `lib/password.ts`).
 *
 * @param byteLength - jumlah byte entropi yang diambil.
 * @returns string hex sepanjang `byteLength * 2` karakter.
 */
export const randomHex = (byteLength: number): string => randomBytes(byteLength).toString('hex');
