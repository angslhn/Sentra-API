import { pool } from '@/lib/pg.js';

import type { DeviceStateData } from '@/@types/globals.js';
import type { PoolClient } from 'pg';

/** Kolom state yang dipakai untuk response. */
const COLUMNS =
  'device_id, channel, desired_value, reported_value, desired_at, reported_at, updated_at';

/**
 * Mengambil seluruh state perangkat (hanya channel stateful yang punya baris).
 *
 * @param deviceId - ID perangkat.
 * @returns daftar state terurut nama channel.
 */
export const listByDevice = async (deviceId: string): Promise<DeviceStateData[]> => {
  const result = await pool.query<DeviceStateData>(
    `
      SELECT ${COLUMNS}
        FROM device_states
       WHERE device_id = $1
       ORDER BY channel ASC
    `,
    [deviceId],
  );

  return result.rows;
};

/**
 * Mengambil state satu channel.
 *
 * @param deviceId - ID perangkat.
 * @param channel - nama channel.
 * @returns state, atau `undefined` bila channel belum punya state.
 */
export const findByDeviceAndChannel = async (
  deviceId: string,
  channel: string,
): Promise<DeviceStateData | undefined> => {
  const result = await pool.query<DeviceStateData>(
    `
      SELECT ${COLUMNS}
        FROM device_states
       WHERE device_id = $1 AND channel = $2
    `,
    [deviceId, channel],
  );

  return result.rows[0];
};

/**
 * Menulis reported state dari telemetri perangkat (upsert).
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param channel - nama channel.
 * @param value - nilai yang dilaporkan perangkat.
 * @returns tidak ada.
 */
export const upsertReported = async (
  client: PoolClient,
  deviceId: string,
  channel: string,
  value: unknown,
): Promise<void> => {
  await client.query(
    `
      INSERT INTO device_states (device_id, channel, reported_value, reported_at, updated_at)
      VALUES ($1, $2, $3::jsonb, now(), now())
      ON CONFLICT (device_id, channel) DO UPDATE
        SET reported_value = EXCLUDED.reported_value,
            reported_at = now(),
            updated_at = now()
    `,
    [deviceId, channel, JSON.stringify(value)],
  );
};

/**
 * Menulis desired state saat command dibuat (upsert).
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param channel - nama channel.
 * @param value - nilai yang diinginkan dashboard.
 * @returns tidak ada.
 */
export const upsertDesired = async (
  client: PoolClient,
  deviceId: string,
  channel: string,
  value: unknown,
): Promise<void> => {
  await client.query(
    `
      INSERT INTO device_states (device_id, channel, desired_value, desired_at, updated_at)
      VALUES ($1, $2, $3::jsonb, now(), now())
      ON CONFLICT (device_id, channel) DO UPDATE
        SET desired_value = EXCLUDED.desired_value,
            desired_at = now(),
            updated_at = now()
    `,
    [deviceId, channel, JSON.stringify(value)],
  );
};

/**
 * Menghapus state satu channel. Dipakai saat jenis channel berubah sehingga
 * state lama tidak lagi bermakna.
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param channel - nama channel.
 * @returns tidak ada.
 */
export const deleteByChannel = async (
  client: PoolClient,
  deviceId: string,
  channel: string,
): Promise<void> => {
  await client.query('DELETE FROM device_states WHERE device_id = $1 AND channel = $2', [
    deviceId,
    channel,
  ]);
};
