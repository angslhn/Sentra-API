import { ResponseError } from '@/helpers/response-error.js';

import * as DeviceInput from '@/validators/inputs/device.input.js';

import type { CreateDeviceInput, UpdateDeviceInput } from '@/@types/globals.js';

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
 * Memvalidasi parameter `device_id` pada URL.
 *
 * @param value - nilai mentah dari `req.params`.
 * @returns ID perangkat valid.
 */
export const validateDeviceId = (value: unknown): string => {
  const error = DeviceInput.validateDeviceId(value);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return String(value);
};

/**
 * Memvalidasi body pembuatan perangkat. `zone_id` opsional; bila tidak dikirim
 * perangkat tidak dikelompokkan ke zona mana pun.
 *
 * @param body - `req.body` mentah.
 * @returns input perangkat bersih.
 */
export const validateCreate = (body: unknown): CreateDeviceInput => {
  const source = asRecord(body);

  const nameError = DeviceInput.validateName(source['name']);
  const zoneError =
    source['zone_id'] === undefined ? undefined : DeviceInput.validateZoneId(source['zone_id']);
  const error = nameError ?? zoneError;

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return {
    name: String(source['name']).trim(),
    zone_id: source['zone_id'] === undefined ? null : (source['zone_id'] as string | null),
  };
};

/**
 * Memvalidasi body perubahan perangkat. Minimal satu field harus dikirim.
 *
 * @param body - `req.body` mentah.
 * @returns input perubahan bersih.
 */
export const validateUpdate = (body: unknown): UpdateDeviceInput => {
  const source = asRecord(body);
  const hasName = Object.prototype.hasOwnProperty.call(source, 'name');
  const hasZone = Object.prototype.hasOwnProperty.call(source, 'zone_id');
  const hasActive = Object.prototype.hasOwnProperty.call(source, 'is_active');

  if (!hasName && !hasZone && !hasActive) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Tidak ada field yang diubah.');
  }

  const input: UpdateDeviceInput = {};

  if (hasName) {
    const error = DeviceInput.validateName(source['name']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.name = String(source['name']).trim();
  }

  if (hasZone) {
    const error = DeviceInput.validateZoneId(source['zone_id']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.zone_id = source['zone_id'] as string | null;
  }

  if (hasActive) {
    const error = DeviceInput.validateIsActive(source['is_active']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.is_active = source['is_active'] as boolean;
  }

  return input;
};

/**
 * Memvalidasi parameter daftar perangkat (halaman dan batas).
 *
 * @param query - `req.query` mentah.
 * @returns batas dan offset yang aman.
 */
export const validateListQuery = (
  query: Record<string, unknown>,
): { limit: number; offset: number } => {
  const toInt = (value: unknown, fallback: number): number => {
    if (value === undefined) return fallback;

    if (typeof value !== 'string' || !/^[0-9]{1,4}$/.test(value)) {
      throw new ResponseError(400, 'Input Tidak Valid', 'Parameter angka tidak valid.');
    }

    return Number(value);
  };

  const limit = Math.min(toInt(query['limit'], 100), 200);
  const page = Math.max(toInt(query['page'], 1), 1);

  return { limit, offset: (page - 1) * limit };
};
