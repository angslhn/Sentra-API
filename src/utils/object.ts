/**
 * Memeriksa apakah nilai berupa objek biasa (bukan `null`, array, atau objek
 * bawaan lain). Dipakai sebelum membaca field dari body/query mentah.
 *
 * @param value - nilai yang diperiksa.
 * @returns `true` bila nilai adalah objek biasa.
 */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
