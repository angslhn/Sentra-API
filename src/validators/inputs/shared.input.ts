/** Pola UUID versi apa pun dalam bentuk kanonik. */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Memeriksa format UUID. Dipakai untuk id resource dan referensi antar-entitas.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateUuid = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !UUID_PATTERN.test(value)) return 'ID tidak valid.';

  return undefined;
};

/**
 * Memeriksa apakah nilai adalah UUID yang valid.
 *
 * @param value - nilai mentah.
 * @returns `true` bila nilai berupa UUID valid.
 */
export const isUuid = (value: unknown): value is string =>
  typeof value === 'string' && UUID_PATTERN.test(value);

/**
 * Memeriksa timestamp ISO 8601 yang bisa diparse. Nilai yang valid dinormalisasi
 * ke ISO string UTC oleh pemanggil bila perlu.
 *
 * @param value - nilai mentah dari query string.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateIsoDateTime = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return 'Waktu harus berupa teks ISO 8601.';
  }

  if (Number.isNaN(Date.parse(value))) return 'Waktu tidak valid.';

  return undefined;
};
