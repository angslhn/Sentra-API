import { ResponseError } from '@/helpers/response-error.js';
import { isUniqueViolation } from '@/helpers/postgres-error.js';

import * as ZoneQuery from '@/queries/zone.js';
import * as Datetime from '@/utils/datetime.js';

import type { CreateZoneInput, UpdateZoneInput, ZoneData } from '@/@types/globals.js';

/** Bentuk zona yang dikirim ke response: waktu sebagai ISO string UTC. */
export type ZoneResponse = Omit<ZoneData, 'created_at' | 'updated_at'> & {
  created_at: string;
  updated_at: string;
};

/**
 * Mengubah baris zona menjadi bentuk response.
 *
 * @param row - baris dari query.
 * @returns zona dengan waktu ISO string UTC.
 */
const toZoneResponse = (row: ZoneData): ZoneResponse => ({
  ...row,
  created_at: Datetime.toIsoUtc(row.created_at),
  updated_at: Datetime.toIsoUtc(row.updated_at),
});

/**
 * Mengambil daftar zona milik pengguna.
 *
 * @param userId - ID pengguna dari sesi.
 * @param options - batas dan offset yang sudah divalidasi.
 * @returns daftar zona.
 */
export const listZones = async (
  userId: string,
  options: { limit: number; offset: number },
): Promise<ZoneResponse[]> => {
  const rows = await ZoneQuery.listByOwner(userId, options);

  return rows.map(toZoneResponse);
};

/**
 * Mengambil satu zona milik pengguna.
 *
 * @param id - ID zona.
 * @param userId - ID pengguna dari sesi.
 * @returns zona. Melempar 404 bila tidak ada atau bukan milik pengguna.
 */
export const getZone = async (id: string, userId: string): Promise<ZoneResponse> => {
  const zone = await ZoneQuery.findByIdAndOwner(id, userId);

  if (!zone) throw new ResponseError(404, 'Tidak Ditemukan', 'Zona tidak ditemukan.');

  return toZoneResponse(zone);
};

/**
 * Membuat zona baru milik pengguna.
 *
 * @param userId - ID pengguna dari sesi.
 * @param input - nama dan jenis zona.
 * @returns zona yang baru dibuat.
 */
export const createZone = async (userId: string, input: CreateZoneInput): Promise<ZoneResponse> => {
  try {
    const zone = await ZoneQuery.insert(userId, input);

    return toZoneResponse(zone);
  } catch (err: unknown) {
    if (isUniqueViolation(err, 'zones_user_name_unique')) {
      throw new ResponseError(409, 'Zona Sudah Ada', 'Nama zona sudah dipakai.');
    }

    throw err;
  }
};

/**
 * Mengubah zona milik pengguna.
 *
 * @param id - ID zona.
 * @param userId - ID pengguna dari sesi.
 * @param changes - field yang diubah.
 * @returns zona setelah diubah. Melempar 404 bila bukan milik pengguna.
 */
export const updateZone = async (
  id: string,
  userId: string,
  changes: UpdateZoneInput,
): Promise<ZoneResponse> => {
  try {
    const zone = await ZoneQuery.updateByIdAndOwner(id, userId, changes);

    if (!zone) throw new ResponseError(404, 'Tidak Ditemukan', 'Zona tidak ditemukan.');

    return toZoneResponse(zone);
  } catch (err: unknown) {
    if (isUniqueViolation(err, 'zones_user_name_unique')) {
      throw new ResponseError(409, 'Zona Sudah Ada', 'Nama zona sudah dipakai.');
    }

    throw err;
  }
};

/**
 * Menghapus zona milik pengguna. Perangkat di zona tersebut tetap ada dan
 * `zone_id`-nya menjadi `NULL`.
 *
 * @param id - ID zona.
 * @param userId - ID pengguna dari sesi.
 * @returns tidak ada. Melempar 404 bila bukan milik pengguna.
 */
export const deleteZone = async (id: string, userId: string): Promise<void> => {
  const deleted = await ZoneQuery.deleteByIdAndOwner(id, userId);

  if (!deleted) throw new ResponseError(404, 'Tidak Ditemukan', 'Zona tidak ditemukan.');
};
