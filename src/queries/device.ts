import { pool } from '@/lib/pg.js';

import type { DeviceAuthData, DeviceData, DeviceListData } from '@/@types/globals.js';
import type { PoolClient } from 'pg';

/** Kolom perangkat yang aman dikirim; `last_seq` dikonversi ke number. */
const COLUMNS =
  'device_id, user_id, zone_id, name, is_active, last_seq::float8 AS last_seq, last_seen_at, created_at, updated_at';

/** Kolom perangkat dengan alias tabel + nama zona untuk tampilan daftar. */
const LIST_COLUMNS =
  'd.device_id, d.user_id, d.zone_id, d.name, d.is_active, d.last_seq::float8 AS last_seq, d.last_seen_at, d.created_at, d.updated_at';

/**
 * Mengambil daftar perangkat milik pengguna beserta nama zonanya.
 *
 * @param userId - ID pemilik.
 * @param options - batas dan offset yang sudah divalidasi.
 * @returns daftar perangkat terurut nama.
 */
export const listByOwner = async (
  userId: string,
  options: { limit: number; offset: number },
): Promise<DeviceListData[]> => {
  const result = await pool.query<DeviceListData>(
    `
      SELECT ${LIST_COLUMNS}, z.name AS zone_name
        FROM devices d
        LEFT JOIN zones z ON z.id = d.zone_id
       WHERE d.user_id = $1
       ORDER BY d.name ASC
       LIMIT $2 OFFSET $3
    `,
    [userId, options.limit, options.offset],
  );

  return result.rows;
};

/**
 * Mengambil satu perangkat milik pengguna beserta nama zonanya.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pemilik.
 * @returns perangkat, atau `undefined` bila tidak ada/bukan milik pengguna.
 */
export const findByIdAndOwner = async (
  deviceId: string,
  userId: string,
): Promise<DeviceListData | undefined> => {
  const result = await pool.query<DeviceListData>(
    `
      SELECT ${LIST_COLUMNS}, z.name AS zone_name
        FROM devices d
        LEFT JOIN zones z ON z.id = d.zone_id
       WHERE d.device_id = $1 AND d.user_id = $2
    `,
    [deviceId, userId],
  );

  return result.rows[0];
};

/**
 * Mengambil data perangkat yang dibutuhkan autentikasi header, termasuk
 * `id_dashboard` pemilik.
 *
 * @param deviceId - ID perangkat dari header.
 * @returns baris autentikasi, atau `undefined` bila perangkat tidak terdaftar.
 */
export const findForAuth = async (deviceId: string): Promise<DeviceAuthData | undefined> => {
  const result = await pool.query<DeviceAuthData>(
    `
      SELECT d.device_id,
             d.user_id,
             d.dashboard_secret_hash,
             d.is_active,
             u.id_dashboard
        FROM devices d
        JOIN users u ON u.id = d.user_id
       WHERE d.device_id = $1
    `,
    [deviceId],
  );

  return result.rows[0];
};

/**
 * Menambah perangkat baru.
 *
 * @param data - data perangkat yang sudah disiapkan service.
 * @returns baris perangkat yang baru dibuat.
 */
export const insert = async (data: {
  device_id: string;
  user_id: string;
  zone_id: string | null;
  name: string;
  dashboard_secret_hash: string;
}): Promise<DeviceData> => {
  const result = await pool.query<DeviceData>(
    `
      INSERT INTO devices
        (device_id, user_id, zone_id, name, dashboard_secret_hash)
      VALUES ($1, $2, $3, $4, $5)
      RETURNING ${COLUMNS}
    `,
    [data.device_id, data.user_id, data.zone_id, data.name, data.dashboard_secret_hash],
  );

  const row = result.rows[0];

  if (!row) throw new Error('INSERT devices tidak mengembalikan baris');

  return row;
};

/**
 * Mengubah perangkat milik pengguna. Hanya kolom pada allowlist yang diproses.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pemilik.
 * @param changes - field yang diubah (sudah divalidasi).
 * @returns perangkat setelah diubah, atau `undefined` bila bukan milik.
 */
export const updateByIdAndOwner = async (
  deviceId: string,
  userId: string,
  changes: {
    name?: string;
    zone_id?: string | null;
    is_active?: boolean;
  },
): Promise<DeviceData | undefined> => {
  const assignments: string[] = [];
  const values: unknown[] = [deviceId, userId];

  if (changes.name !== undefined) {
    values.push(changes.name);
    assignments.push(`name = $${values.length}`);
  }

  if (changes.zone_id !== undefined) {
    values.push(changes.zone_id);
    assignments.push(`zone_id = $${values.length}`);
  }

  if (changes.is_active !== undefined) {
    values.push(changes.is_active);
    assignments.push(`is_active = $${values.length}`);
  }

  if (assignments.length === 0) return findByIdAndOwner(deviceId, userId);

  const result = await pool.query<DeviceData>(
    `
      UPDATE devices
         SET ${assignments.join(', ')}, updated_at = now()
       WHERE device_id = $1 AND user_id = $2
       RETURNING ${COLUMNS}
    `,
    values,
  );

  return result.rows[0];
};

/**
 * Mengganti hash secret perangkat. Secret lama langsung tidak berlaku.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pemilik.
 * @param secretHash - hash SHA-256 secret baru.
 * @returns `true` bila baris diperbarui.
 */
export const updateSecretHash = async (
  deviceId: string,
  userId: string,
  secretHash: string,
): Promise<boolean> => {
  const result = await pool.query(
    `
      UPDATE devices
         SET dashboard_secret_hash = $3,
             updated_at = now()
       WHERE device_id = $1 AND user_id = $2
    `,
    [deviceId, userId, secretHash],
  );

  return (result.rowCount ?? 0) > 0;
};

/**
 * Menghapus perangkat milik pengguna. Channel, state, telemetri, dan command
 * ikut terhapus lewat FK `ON DELETE CASCADE`.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pemilik.
 * @returns `true` bila ada baris terhapus.
 */
export const deleteByIdAndOwner = async (deviceId: string, userId: string): Promise<boolean> => {
  const result = await pool.query('DELETE FROM devices WHERE device_id = $1 AND user_id = $2', [
    deviceId,
    userId,
  ]);

  return (result.rowCount ?? 0) > 0;
};

/**
 * Memperbarui `last_seq` dan `last_seen_at` setelah telemetri diterima. Seq lama
 * yang dikirim ulang tidak memundurkan `last_seq`.
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param seq - seq paket telemetri.
 * @returns tidak ada.
 */
export const touchOnTelemetry = async (
  client: PoolClient,
  deviceId: string,
  seq: number,
): Promise<void> => {
  await client.query(
    `
      UPDATE devices
         SET last_seq = GREATEST(last_seq, $2::bigint),
             last_seen_at = now(),
             updated_at = now()
       WHERE device_id = $1
         AND $2::bigint >= last_seq
    `,
    [deviceId, seq],
  );
};

/**
 * Menyaring daftar ID perangkat yang benar-benar dimiliki pengguna. Dipakai
 * WebSocket saat klien berlangganan.
 *
 * @param userId - ID pemilik.
 * @param deviceIds - ID perangkat yang diminta.
 * @returns ID perangkat yang dimiliki pengguna.
 */
export const filterOwnedIds = async (userId: string, deviceIds: string[]): Promise<string[]> => {
  if (deviceIds.length === 0) return [];

  const result = await pool.query<{ device_id: string }>(
    `
      SELECT device_id
        FROM devices
       WHERE user_id = $1 AND device_id = ANY($2::text[])
    `,
    [userId, deviceIds],
  );

  return result.rows.map((row: { device_id: string }): string => row.device_id);
};
