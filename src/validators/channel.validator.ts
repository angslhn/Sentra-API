import { ResponseError } from '@/helpers/response-error.js';

import * as ChannelInput from '@/validators/inputs/device-channel.input.js';

import type {
  ChannelDataType,
  ChannelDirection,
  ChannelKind,
  ChannelWidget,
  CreateChannelInput,
  DeviceChannelData,
} from '@/@types/globals.js';

/**
 * Mengambil body mentah sebagai record tanpa mempercayai tipenya.
 *
 * @param body - `req.body` mentah.
 * @returns objek body, atau objek kosong bila bukan objek.
 */
const asRecord = (body: unknown): Record<string, unknown> =>
  typeof body === 'object' && body !== null && !Array.isArray(body)
    ? (body as Record<string, unknown>)
    : {};

/**
 * Memeriksa satu field opsional teks dan mengembalikan nilai ternormalisasi.
 *
 * @param value - nilai mentah.
 * @param validator - validator field.
 * @param label - nama field untuk pesan galat.
 * @returns teks yang sudah di-trim, atau `null`.
 */
const optionalText = (
  value: unknown,
  validator: (input: unknown) => string | undefined,
  label: string,
): string | null => {
  if (value === undefined || value === null) return null;

  const error = validator(value);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', `${label}: ${error}`);

  const text = String(value).trim();

  return text.length === 0 ? null : text;
};

/**
 * Memeriksa satu field angka opsional.
 *
 * @param value - nilai mentah.
 * @param label - nama field untuk pesan galat.
 * @returns angka, atau `null`.
 */
const optionalNumber = (value: unknown, label: string): number | null => {
  if (value === undefined || value === null) return null;

  const error = ChannelInput.validateScaleNumber(value);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', `${label}: ${error}`);

  return value as number;
};

/**
 * Menormalkan dan memeriksa konfigurasi channel secara utuh. Field yang tidak
 * relevan dengan `kind` dikosongkan supaya database tidak menyimpan kombinasi
 * yang menyesatkan.
 *
 * @param input - konfigurasi channel sebelum dinormalkan.
 * @returns konfigurasi channel yang konsisten.
 */
export const normalizeConfiguration = (input: CreateChannelInput): CreateChannelInput => {
  const kind = input.kind;
  const mappingError = ChannelInput.validateWidgetMapping(kind, input.data_type, input.widget);

  if (mappingError) throw new ResponseError(400, 'Input Tidak Valid', mappingError);

  const enumValues =
    kind === 'status' && input.enum_values
      ? input.enum_values.map((item: string): string => item.trim())
      : null;

  if (kind === 'status' && !enumValues) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Channel status wajib memiliki enum_values.');
  }

  const direction = kind === 'event' ? input.direction : null;

  if (kind === 'event' && !direction) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Channel event wajib memiliki direction.');
  }

  const minValue = kind === 'sensor' ? input.min_value : null;
  const maxValue = kind === 'sensor' ? input.max_value : null;

  if (minValue !== null && maxValue !== null && minValue >= maxValue) {
    throw new ResponseError(
      400,
      'Input Tidak Valid',
      'Nilai minimum harus lebih kecil dari maksimum.',
    );
  }

  return {
    ...input,
    unit: input.unit,
    min_value: minValue,
    max_value: maxValue,
    enum_values: enumValues,
    true_label: kind === 'actuator' ? input.true_label : null,
    false_label: kind === 'actuator' ? input.false_label : null,
    direction,
  };
};

/**
 * Memvalidasi body pembuatan channel.
 *
 * @param body - `req.body` mentah.
 * @returns konfigurasi channel bersih.
 */
export const validateCreate = (body: unknown): CreateChannelInput => {
  const source = asRecord(body);

  const error =
    ChannelInput.validateChannel(source['channel']) ??
    ChannelInput.validateKey(source['key']) ??
    ChannelInput.validateKind(source['kind']) ??
    ChannelInput.validateDataType(source['data_type']) ??
    ChannelInput.validateWidget(source['widget']) ??
    ChannelInput.validateUnit(source['unit']) ??
    ChannelInput.validateLabel(source['true_label']) ??
    ChannelInput.validateLabel(source['false_label']) ??
    ChannelInput.validateScaleNumber(source['min']) ??
    ChannelInput.validateScaleNumber(source['max']) ??
    (source['enum_values'] === undefined
      ? undefined
      : ChannelInput.validateEnumValues(source['enum_values'])) ??
    (source['direction'] === undefined
      ? undefined
      : ChannelInput.validateDirection(source['direction']));

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  const input: CreateChannelInput = {
    channel: String(source['channel']),
    key: String(source['key']),
    kind: source['kind'] as ChannelKind,
    data_type: source['data_type'] as ChannelDataType,
    widget: source['widget'] as ChannelWidget,
    unit: optionalText(source['unit'], ChannelInput.validateUnit, 'Satuan'),
    min_value: optionalNumber(source['min'], 'Minimum'),
    max_value: optionalNumber(source['max'], 'Maksimum'),
    enum_values:
      source['enum_values'] === undefined
        ? null
        : (source['enum_values'] as string[]).map((item: string): string => item.trim()),
    true_label: optionalText(source['true_label'], ChannelInput.validateLabel, 'Label nyala'),
    false_label: optionalText(source['false_label'], ChannelInput.validateLabel, 'Label mati'),
    direction: source['direction'] === undefined ? null : (source['direction'] as ChannelDirection),
  };

  return normalizeConfiguration(input);
};

/**
 * Memvalidasi body perubahan channel terhadap konfigurasi yang sudah ada.
 * Mengembalikan konfigurasi lengkap (bukan parsial) supaya service dapat menulis
 * semua kolom yang relevan sekaligus.
 *
 * @param body - `req.body` mentah.
 * @param existing - baris channel saat ini.
 * @returns konfigurasi hasil penggabungan dan normalisasi.
 */
export const validateUpdate = (body: unknown, existing: DeviceChannelData): CreateChannelInput => {
  const source = asRecord(body);
  const has = (key: string): boolean => Object.prototype.hasOwnProperty.call(source, key);

  if (
    ![
      'key',
      'kind',
      'data_type',
      'widget',
      'unit',
      'min',
      'max',
      'enum_values',
      'true_label',
      'false_label',
      'direction',
    ].some(has)
  ) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Tidak ada field yang diubah.');
  }

  const input: CreateChannelInput = {
    channel: existing.channel,
    key: existing.key,
    kind: existing.kind,
    data_type: existing.data_type,
    widget: existing.widget,
    unit: existing.unit,
    min_value: existing.min_value,
    max_value: existing.max_value,
    enum_values: existing.enum_values,
    true_label: existing.true_label,
    false_label: existing.false_label,
    direction: existing.direction,
  };

  if (has('key')) {
    const error = ChannelInput.validateKey(source['key']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.key = String(source['key']);
  }

  if (has('kind')) {
    const error = ChannelInput.validateKind(source['kind']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.kind = source['kind'] as ChannelKind;
  }

  if (has('data_type')) {
    const error = ChannelInput.validateDataType(source['data_type']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.data_type = source['data_type'] as ChannelDataType;
  }

  if (has('widget')) {
    const error = ChannelInput.validateWidget(source['widget']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.widget = source['widget'] as ChannelWidget;
  }

  if (has('unit')) input.unit = optionalText(source['unit'], ChannelInput.validateUnit, 'Satuan');

  if (has('min')) input.min_value = optionalNumber(source['min'], 'Minimum');

  if (has('max')) input.max_value = optionalNumber(source['max'], 'Maksimum');

  if (has('enum_values')) {
    if (source['enum_values'] === null) {
      input.enum_values = null;
    } else {
      const error = ChannelInput.validateEnumValues(source['enum_values']);

      if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

      input.enum_values = (source['enum_values'] as string[]).map((item: string): string =>
        item.trim(),
      );
    }
  }

  if (has('true_label')) {
    input.true_label = optionalText(
      source['true_label'],
      ChannelInput.validateLabel,
      'Label nyala',
    );
  }

  if (has('false_label')) {
    input.false_label = optionalText(
      source['false_label'],
      ChannelInput.validateLabel,
      'Label mati',
    );
  }

  if (has('direction')) {
    if (source['direction'] === null) {
      input.direction = null;
    } else {
      const error = ChannelInput.validateDirection(source['direction']);

      if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

      input.direction = source['direction'] as ChannelDirection;
    }
  }

  return normalizeConfiguration(input);
};

/**
 * Memvalidasi parameter `channel` pada URL.
 *
 * @param value - nilai mentah dari `req.params`.
 * @returns nama channel valid.
 */
export const validateChannelParam = (value: unknown): string => {
  const error = ChannelInput.validateChannel(value);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return String(value);
};
