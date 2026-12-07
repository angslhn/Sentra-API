/** Aturan username: 3–32 karakter, huruf kecil/angka/titik/garis bawah/tanda hubung. */
const USERNAME_PATTERN = /^[a-z0-9._-]{3,32}$/;

/** Batas panjang kata sandi. Spasi di tepi tidak dibuang karena bagian dari sandi. */
const PASSWORD_MIN_LENGTH = 8;
const PASSWORD_MAX_LENGTH = 128;

/**
 * Memeriksa username. Nilai dinormalisasi (trim + huruf kecil) sebelum
 * dicocokkan, sesuai aturan penyimpanan di `schema.sql`.
 *
 * @param value - nilai mentah dari client (tipe tidak dipercaya).
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateUsername = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return 'Username harus berupa teks.';

  const normalized = value.trim().toLowerCase();

  if (!USERNAME_PATTERN.test(normalized)) {
    return 'Username harus 3–32 karakter: huruf, angka, titik, garis bawah, atau tanda hubung.';
  }

  return undefined;
};

/**
 * Memeriksa panjang kata sandi. Tidak memeriksa kekuatan karakter khusus;
 * fokus pada batas yang aman untuk algoritma hash.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validatePassword = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return 'Kata sandi harus berupa teks.';

  if (value.length < PASSWORD_MIN_LENGTH || value.length > PASSWORD_MAX_LENGTH) {
    return `Kata sandi harus ${PASSWORD_MIN_LENGTH}–${PASSWORD_MAX_LENGTH} karakter.`;
  }

  return undefined;
};
