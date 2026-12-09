import type { ZoneKind } from '@/@types/globals.js';

/** Panjang minimum dan maksimum nama zona, sesuai constraint `zones_name_length`. */
const NAME_MIN_LENGTH = 1;
const NAME_MAX_LENGTH = 60;

/**
 * Memeriksa nama zona. Nilai di-trim sebelum panjangnya diperiksa.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateName = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return 'Nama zona harus berupa teks.';

  const length = value.trim().length;

  if (length < NAME_MIN_LENGTH || length > NAME_MAX_LENGTH) {
    return `Nama zona harus ${NAME_MIN_LENGTH}–${NAME_MAX_LENGTH} karakter.`;
  }

  return undefined;
};

/**
 * Memeriksa jenis zona. Hanya `room` dan `area` yang sah.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateKind = (value: unknown): string | undefined => {
  if (value !== 'room' && value !== 'area') {
    return 'Jenis zona harus "room" atau "area".';
  }

  return undefined;
};

/**
 * Mempersempit nilai menjadi `ZoneKind`. Hanya dipanggil setelah validasi lolos.
 *
 * @param value - nilai yang sudah lolos `validateKind`.
 * @returns nilai sebagai `ZoneKind`.
 */
export const toZoneKind = (value: unknown): ZoneKind => (value === 'area' ? 'area' : 'room');
