import { isUuid } from '@/validators/inputs/shared.input.js';

/** Panjang minimum dan maksimum nama perangkat, sesuai `devices_name_length`. */
const NAME_MIN_LENGTH = 1;
const NAME_MAX_LENGTH = 80;

/** Pola `device_id`, sesuai constraint `devices_id_format`. */
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{3,64}$/;

/**
 * Memeriksa nama tampilan perangkat.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateName = (value: unknown): string | undefined => {
  if (typeof value !== 'string') return 'Nama perangkat harus berupa teks.';

  const length = value.trim().length;

  if (length < NAME_MIN_LENGTH || length > NAME_MAX_LENGTH) {
    return `Nama perangkat harus ${NAME_MIN_LENGTH}–${NAME_MAX_LENGTH} karakter.`;
  }

  return undefined;
};

/**
 * Memeriksa format `device_id` (dipakai pada parameter URL).
 *
 * @param value - nilai mentah dari `req.params`.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateDeviceId = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !DEVICE_ID_PATTERN.test(value)) {
    return 'ID perangkat tidak valid.';
  }

  return undefined;
};

/**
 * Memeriksa referensi zona. `null` berarti perangkat tidak dikelompokkan; nilai
 * lain wajib UUID.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateZoneId = (value: unknown): string | undefined => {
  if (value === null) return undefined;

  if (!isUuid(value)) return 'ID zona tidak valid.';

  return undefined;
};

/**
 * Memeriksa nilai aktif/nonaktif perangkat.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateIsActive = (value: unknown): string | undefined => {
  if (typeof value !== 'boolean') return 'Status aktif harus berupa boolean.';

  return undefined;
};
