import { ResponseError } from '@/helpers/response-error.js';

import * as SharedInput from '@/validators/inputs/shared.input.js';
import * as ZoneInput from '@/validators/inputs/zone.input.js';

import type { CreateZoneInput, UpdateZoneInput, ZoneKind } from '@/@types/globals.js';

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
 * Memvalidasi parameter ID zona.
 *
 * @param value - nilai mentah dari `req.params`.
 * @returns ID zona valid.
 */
export const validateId = (value: unknown): string => {
  const error = SharedInput.validateUuid(value);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return String(value);
};

/**
 * Memvalidasi body pembuatan zona.
 *
 * @param body - `req.body` mentah.
 * @returns input zona bersih.
 */
export const validateCreate = (body: unknown): CreateZoneInput => {
  const source = asRecord(body);

  const error = ZoneInput.validateName(source['name']) ?? ZoneInput.validateKind(source['kind']);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return {
    name: String(source['name']).trim(),
    kind: ZoneInput.toZoneKind(source['kind']) as ZoneKind,
  };
};

/**
 * Memvalidasi body perubahan zona. Minimal satu field harus dikirim.
 *
 * @param body - `req.body` mentah.
 * @returns input perubahan bersih.
 */
export const validateUpdate = (body: unknown): UpdateZoneInput => {
  const source = asRecord(body);
  const hasName = Object.prototype.hasOwnProperty.call(source, 'name');
  const hasKind = Object.prototype.hasOwnProperty.call(source, 'kind');

  if (!hasName && !hasKind) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Tidak ada field yang diubah.');
  }

  const input: UpdateZoneInput = {};

  if (hasName) {
    const error = ZoneInput.validateName(source['name']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.name = String(source['name']).trim();
  }

  if (hasKind) {
    const error = ZoneInput.validateKind(source['kind']);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    input.kind = ZoneInput.toZoneKind(source['kind']);
  }

  return input;
};

/**
 * Memvalidasi parameter daftar zona (halaman dan batas).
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
