import { env } from '@/config/env.js';
import * as DeviceCredential from '@/helpers/device-credential.js';
import { isUniqueViolation } from '@/helpers/postgres-error.js';
import { ResponseError } from '@/helpers/response-error.js';

import * as DeviceQuery from '@/queries/device.js';
import * as UserQuery from '@/queries/user.js';
import * as ZoneQuery from '@/queries/zone.js';
import * as Datetime from '@/utils/datetime.js';

import type { CreateDeviceInput, DeviceData, UpdateDeviceInput } from '@/@types/globals.js';

/** Bentuk perangkat yang dikirim ke response. */
export type DeviceResponse = Omit<DeviceData, 'last_seen_at' | 'created_at' | 'updated_at'> & {
  zone_name: string | null;
  last_seen_at: string | null;
  created_at: string;
  updated_at: string;
  online: boolean;
};

/** Tiga nilai yang perlu ditanam ke firmware; secret hanya tampil sekali. */
export type DeviceCredentials = {
  device_id: string;
  id_dashboard: string;
  dashboard_secret_key: string;
};

/** Hasil pembuatan perangkat: data perangkat + kredensial sekali tampil. */
export type CreateDeviceResult = {
  device: DeviceResponse;
  credentials: DeviceCredentials;
};

/** Batas percobaan ulang bila ID/secret acak bertabrakan. */
const CREDENTIAL_RETRY_LIMIT = 5;

/**
 * Menghitung status online dari `last_seen_at` dan status aktif. Tidak ada
 * kolom online tersendiri; ambang waktu dibaca dari env.
 *
 * @param device - baris perangkat.
 * @returns `true` bila perangkat aktif dan baru terlihat.
 */
const isOnline = (device: DeviceData): boolean => {
  if (!device.is_active || device.last_seen_at === null) return false;

  const elapsedMs = Date.now() - device.last_seen_at.getTime();

  return elapsedMs <= env.deviceOfflineAfterSeconds * 1000;
};

/**
 * Mengubah baris perangkat menjadi bentuk response.
 *
 * @param row - baris perangkat (dengan nama zona opsional).
 * @returns perangkat dengan waktu ISO string UTC dan status online.
 */
const toDeviceResponse = (row: DeviceData & { zone_name?: string | null }): DeviceResponse => ({
  ...row,
  zone_name: row.zone_name ?? null,
  last_seen_at: Datetime.toIsoUtcOrNull(row.last_seen_at),
  created_at: Datetime.toIsoUtc(row.created_at),
  updated_at: Datetime.toIsoUtc(row.updated_at),
  online: isOnline(row),
});

/**
 * Memastikan zona yang dirujuk benar-benar milik pengguna.
 *
 * @param zoneId - ID zona, atau `null`.
 * @param userId - ID pengguna dari sesi.
 * @returns tidak ada. Melempar 400 bila zona tidak ditemukan.
 */
const assertZoneOwned = async (zoneId: string | null, userId: string): Promise<void> => {
  if (zoneId === null) return;

  const zone = await ZoneQuery.findByIdAndOwner(zoneId, userId);

  if (!zone) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Zona tidak ditemukan.');
  }
};

/**
 * Mengambil daftar perangkat milik pengguna.
 *
 * @param userId - ID pengguna dari sesi.
 * @param options - batas dan offset yang sudah divalidasi.
 * @returns daftar perangkat.
 */
export const listDevices = async (
  userId: string,
  options: { limit: number; offset: number },
): Promise<DeviceResponse[]> => {
  const rows = await DeviceQuery.listByOwner(userId, options);

  return rows.map(toDeviceResponse);
};

/**
 * Mengambil satu perangkat milik pengguna.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns perangkat. Melempar 404 bila tidak ada atau bukan milik pengguna.
 */
export const getDevice = async (deviceId: string, userId: string): Promise<DeviceResponse> => {
  const device = await DeviceQuery.findByIdAndOwner(deviceId, userId);

  if (!device) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');

  return toDeviceResponse(device);
};

/**
 * Menambah perangkat baru. ID dan secret dibuat server; secret hanya
 * dikembalikan sekali dalam hasil ini.
 *
 * @param userId - ID pengguna dari sesi.
 * @param input - nama dan zona perangkat.
 * @returns perangkat dan kredensial firmware.
 */
export const createDevice = async (
  userId: string,
  input: CreateDeviceInput,
): Promise<CreateDeviceResult> => {
  const user = await UserQuery.findById(userId);

  if (!user) {
    throw new ResponseError(
      401,
      'Tidak Terautentikasi',
      'Sesi tidak valid. Silakan masuk kembali.',
    );
  }

  await assertZoneOwned(input.zone_id, userId);

  for (let attempt = 1; attempt <= CREDENTIAL_RETRY_LIMIT; attempt += 1) {
    const deviceId = DeviceCredential.generateDeviceId();
    const secret = DeviceCredential.generateDeviceSecret();

    try {
      await DeviceQuery.insert({
        device_id: deviceId,
        user_id: userId,
        zone_id: input.zone_id,
        name: input.name,
        dashboard_secret_hash: DeviceCredential.hashDeviceSecret(secret),
      });

      const created = await DeviceQuery.findByIdAndOwner(deviceId, userId);

      if (!created) throw new Error('Perangkat yang baru dibuat tidak dapat dibaca kembali');

      return {
        device: toDeviceResponse(created),
        credentials: {
          device_id: deviceId,
          id_dashboard: user.id_dashboard,
          dashboard_secret_key: secret,
        },
      };
    } catch (err: unknown) {
      const collision =
        isUniqueViolation(err, 'devices_pkey') ||
        isUniqueViolation(err, 'devices_dashboard_secret_hash_key');

      // Tabrakan kredensial acak sangat jarang; ulangi dengan nilai baru.
      if (collision && attempt < CREDENTIAL_RETRY_LIMIT) continue;

      throw err;
    }
  }

  throw new ResponseError(500, 'Kesalahan Server', 'Gagal membuat kredensial perangkat.');
};

/**
 * Mengubah perangkat milik pengguna.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param changes - field yang diubah.
 * @returns perangkat setelah diubah. Melempar 404 bila bukan milik pengguna.
 */
export const updateDevice = async (
  deviceId: string,
  userId: string,
  changes: UpdateDeviceInput,
): Promise<DeviceResponse> => {
  if (changes.zone_id !== undefined) {
    await assertZoneOwned(changes.zone_id, userId);
  }

  const updated = await DeviceQuery.updateByIdAndOwner(deviceId, userId, changes);

  if (!updated) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');

  const refreshed = await DeviceQuery.findByIdAndOwner(deviceId, userId);

  return toDeviceResponse(refreshed ?? updated);
};

/**
 * Menghapus perangkat milik pengguna beserta channel, state, telemetri, dan
 * command-nya (lewat FK cascade).
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns tidak ada. Melempar 404 bila bukan milik pengguna.
 */
export const deleteDevice = async (deviceId: string, userId: string): Promise<void> => {
  const deleted = await DeviceQuery.deleteByIdAndOwner(deviceId, userId);

  if (!deleted) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');
};

/**
 * Merotasi `DASHBOARD_SECRET_KEY` satu perangkat. `DEVICE_ID` dan
 * `ID_DASHBOARD` tidak berubah; secret lama langsung tidak berlaku.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns kredensial baru dengan secret sekali tampil.
 */
export const rotateDeviceSecret = async (
  deviceId: string,
  userId: string,
): Promise<DeviceCredentials> => {
  const device = await DeviceQuery.findByIdAndOwner(deviceId, userId);

  if (!device) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');

  const user = await UserQuery.findById(userId);

  if (!user) {
    throw new ResponseError(
      401,
      'Tidak Terautentikasi',
      'Sesi tidak valid. Silakan masuk kembali.',
    );
  }

  for (let attempt = 1; attempt <= CREDENTIAL_RETRY_LIMIT; attempt += 1) {
    const secret = DeviceCredential.generateDeviceSecret();

    try {
      const updated = await DeviceQuery.updateSecretHash(
        deviceId,
        userId,
        DeviceCredential.hashDeviceSecret(secret),
      );

      if (!updated) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');

      return {
        device_id: deviceId,
        id_dashboard: user.id_dashboard,
        dashboard_secret_key: secret,
      };
    } catch (err: unknown) {
      if (
        isUniqueViolation(err, 'devices_dashboard_secret_hash_key') &&
        attempt < CREDENTIAL_RETRY_LIMIT
      ) {
        continue;
      }

      throw err;
    }
  }

  throw new ResponseError(500, 'Kesalahan Server', 'Gagal membuat secret perangkat.');
};
