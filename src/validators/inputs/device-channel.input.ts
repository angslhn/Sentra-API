import type {
  ChannelDataType,
  ChannelDirection,
  ChannelKind,
  ChannelWidget,
} from '@/@types/globals.js';

/** Pola nama channel/Vn, sesuai `device_channels_channel_format`. */
const CHANNEL_PATTERN = /^V[0-9]{1,3}$/;

/** Pola key internal, sesuai `device_channels_key_format`. */
const KEY_PATTERN = /^[a-z][a-z0-9_]{1,63}$/;

/** Batas panjang label dan satuan yang ditampilkan di dashboard. */
const LABEL_MAX_LENGTH = 40;
const UNIT_MAX_LENGTH = 16;

/** Batas daftar nilai status, sesuai PRD 9.6 dan constraint skema. */
const ENUM_MIN_VALUES = 2;
const ENUM_MAX_VALUES = 20;
const ENUM_VALUE_MAX_LENGTH = 32;

/** Daftar nilai sah untuk field enum channel. */
export const CHANNEL_KINDS: readonly ChannelKind[] = ['sensor', 'actuator', 'event', 'status'];
export const CHANNEL_DATA_TYPES: readonly ChannelDataType[] = ['number', 'boolean', 'string'];
export const CHANNEL_WIDGETS: readonly ChannelWidget[] = [
  'line_chart',
  'gauge',
  'switch',
  'button',
  'status',
];
export const CHANNEL_DIRECTIONS: readonly ChannelDirection[] = ['in', 'out', 'both'];

/**
 * Memeriksa nama channel/Vn. Huruf `V` wajib kapital dan diikuti 1–3 digit.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateChannel = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !CHANNEL_PATTERN.test(value)) {
    return 'Nama channel harus berbentuk Vn, mis. V0.';
  }

  return undefined;
};

/**
 * Memeriksa key internal channel.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateKey = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !KEY_PATTERN.test(value)) {
    return 'Key harus 2–64 karakter: huruf kecil, angka, atau garis bawah, diawali huruf.';
  }

  return undefined;
};

/**
 * Memeriksa jenis channel.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateKind = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !CHANNEL_KINDS.includes(value as ChannelKind)) {
    return 'Jenis channel tidak valid.';
  }

  return undefined;
};

/**
 * Memeriksa tipe data channel.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateDataType = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !CHANNEL_DATA_TYPES.includes(value as ChannelDataType)) {
    return 'Tipe data channel tidak valid.';
  }

  return undefined;
};

/**
 * Memeriksa widget channel.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateWidget = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !CHANNEL_WIDGETS.includes(value as ChannelWidget)) {
    return 'Widget channel tidak valid.';
  }

  return undefined;
};

/**
 * Memeriksa arah interaksi channel event.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateDirection = (value: unknown): string | undefined => {
  if (typeof value !== 'string' || !CHANNEL_DIRECTIONS.includes(value as ChannelDirection)) {
    return 'Arah channel harus "in", "out", atau "both".';
  }

  return undefined;
};

/**
 * Memeriksa satuan opsional. String kosong dinormalisasi menjadi `null` oleh
 * validator domain.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateUnit = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;

  if (typeof value !== 'string' || value.trim().length > UNIT_MAX_LENGTH) {
    return `Satuan maksimal ${UNIT_MAX_LENGTH} karakter.`;
  }

  return undefined;
};

/**
 * Memeriksa label switch opsional.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateLabel = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;

  if (typeof value !== 'string' || value.trim().length > LABEL_MAX_LENGTH) {
    return `Label maksimal ${LABEL_MAX_LENGTH} karakter.`;
  }

  return undefined;
};

/**
 * Memeriksa angka skala opsional. Nilai harus bilangan hingga.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateScaleNumber = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;

  if (typeof value !== 'number' || !Number.isFinite(value)) {
    return 'Skala minimum/maksimum harus berupa angka.';
  }

  return undefined;
};

/**
 * Memeriksa daftar nilai status: 2–20 nilai, tiap nilai 1–32 karakter setelah
 * trim, case-sensitive, dan tidak duplikat.
 *
 * @param value - nilai mentah dari client.
 * @returns pesan galat, atau `undefined` bila valid.
 */
export const validateEnumValues = (value: unknown): string | undefined => {
  if (!Array.isArray(value)) return 'Daftar nilai status harus berupa array teks.';

  if (value.length < ENUM_MIN_VALUES || value.length > ENUM_MAX_VALUES) {
    return `Daftar nilai status harus ${ENUM_MIN_VALUES}–${ENUM_MAX_VALUES} nilai.`;
  }

  const seen = new Set<string>();

  for (const item of value) {
    if (typeof item !== 'string') return 'Setiap nilai status harus berupa teks.';

    const trimmed = item.trim();

    if (trimmed.length === 0 || trimmed.length > ENUM_VALUE_MAX_LENGTH) {
      return `Setiap nilai status harus 1–${ENUM_VALUE_MAX_LENGTH} karakter.`;
    }

    if (seen.has(trimmed)) return 'Nilai status tidak boleh duplikat.';

    seen.add(trimmed);
  }

  return undefined;
};

/**
 * Memeriksa pemetaan `kind`/`data_type`/`widget`, sesuai PRD 9.6.
 *
 * @param kind - jenis channel.
 * @param dataType - tipe data channel.
 * @param widget - widget dashboard.
 * @returns pesan galat, atau `undefined` bila kombinasi sah.
 */
export const validateWidgetMapping = (
  kind: ChannelKind,
  dataType: ChannelDataType,
  widget: ChannelWidget,
): string | undefined => {
  if (
    kind === 'sensor' &&
    dataType === 'number' &&
    (widget === 'line_chart' || widget === 'gauge')
  ) {
    return undefined;
  }

  if (kind === 'actuator' && dataType === 'boolean' && widget === 'switch') return undefined;

  if (
    kind === 'event' &&
    (dataType === 'string' || dataType === 'boolean') &&
    (widget === 'button' || widget === 'status')
  ) {
    return undefined;
  }

  if (kind === 'status' && dataType === 'string' && widget === 'status') return undefined;

  return 'Widget tidak cocok dengan jenis dan tipe data channel.';
};
