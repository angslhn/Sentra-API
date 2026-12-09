import { pool } from '@/lib/pg.js';

import type { CreateChannelInput, DeviceChannelData } from '@/@types/globals.js';
import type { PoolClient } from 'pg';

/** Kolom channel; kolom numeric dikonversi supaya response berupa angka JSON. */
const COLUMNS =
  'device_id, channel, key, kind, data_type, widget, unit, min_value::float8 AS min_value, max_value::float8 AS max_value, enum_values, true_label, false_label, direction, created_at, updated_at';

/**
 * Mengambil seluruh channel milik satu perangkat.
 *
 * @param deviceId - ID perangkat.
 * @returns daftar channel terurut nama.
 */
export const listByDevice = async (deviceId: string): Promise<DeviceChannelData[]> => {
  const result = await pool.query<DeviceChannelData>(
    `
      SELECT ${COLUMNS}
        FROM device_channels
       WHERE device_id = $1
       ORDER BY channel ASC
    `,
    [deviceId],
  );

  return result.rows;
};

/**
 * Mengambil satu channel perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param channel - nama channel (Vn).
 * @returns channel, atau `undefined` bila tidak ada.
 */
export const findByDeviceAndChannel = async (
  deviceId: string,
  channel: string,
): Promise<DeviceChannelData | undefined> => {
  const result = await pool.query<DeviceChannelData>(
    `
      SELECT ${COLUMNS}
        FROM device_channels
       WHERE device_id = $1 AND channel = $2
    `,
    [deviceId, channel],
  );

  return result.rows[0];
};

/**
 * Mengambil channel berdasarkan key internal.
 *
 * @param deviceId - ID perangkat.
 * @param key - key internal channel.
 * @returns channel, atau `undefined` bila tidak ada.
 */
export const findByDeviceAndKey = async (
  deviceId: string,
  key: string,
): Promise<DeviceChannelData | undefined> => {
  const result = await pool.query<DeviceChannelData>(
    `
      SELECT ${COLUMNS}
        FROM device_channels
       WHERE device_id = $1 AND key = $2
    `,
    [deviceId, key],
  );

  return result.rows[0];
};

/**
 * Menambah channel baru.
 *
 * @param deviceId - ID perangkat pemilik channel.
 * @param input - konfigurasi channel yang sudah divalidasi.
 * @returns baris channel yang baru dibuat.
 */
export const insert = async (
  deviceId: string,
  input: CreateChannelInput,
): Promise<DeviceChannelData> => {
  const result = await pool.query<DeviceChannelData>(
    `
      INSERT INTO device_channels
        (
          device_id,
          channel,
          key,
          kind,
          data_type,
          widget,
          unit,
          min_value,
          max_value,
          enum_values,
          true_label,
          false_label,
          direction
        )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
      RETURNING ${COLUMNS}
    `,
    [
      deviceId,
      input.channel,
      input.key,
      input.kind,
      input.data_type,
      input.widget,
      input.unit,
      input.min_value,
      input.max_value,
      input.enum_values,
      input.true_label,
      input.false_label,
      input.direction,
    ],
  );

  const row = result.rows[0];

  if (!row) throw new Error('INSERT device_channels tidak mengembalikan baris');

  return row;
};

/**
 * Mengganti seluruh konfigurasi channel. Channel itu sendiri tidak berubah.
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param channel - nama channel.
 * @param input - konfigurasi lengkap hasil validasi.
 * @returns baris setelah diubah, atau `undefined` bila tidak ada.
 */
export const update = async (
  client: PoolClient,
  deviceId: string,
  channel: string,
  input: CreateChannelInput,
): Promise<DeviceChannelData | undefined> => {
  const result = await client.query<DeviceChannelData>(
    `
      UPDATE device_channels
         SET key = $3,
             kind = $4,
             data_type = $5,
             widget = $6,
             unit = $7,
             min_value = $8,
             max_value = $9,
             enum_values = $10,
             true_label = $11,
             false_label = $12,
             direction = $13,
             updated_at = now()
       WHERE device_id = $1 AND channel = $2
       RETURNING ${COLUMNS}
    `,
    [
      deviceId,
      channel,
      input.key,
      input.kind,
      input.data_type,
      input.widget,
      input.unit,
      input.min_value,
      input.max_value,
      input.enum_values,
      input.true_label,
      input.false_label,
      input.direction,
    ],
  );

  return result.rows[0];
};

/**
 * Menghapus channel. State dan data telemetri lama mengikuti aturan FK/cascade.
 *
 * @param deviceId - ID perangkat.
 * @param channel - nama channel.
 * @returns `true` bila ada baris terhapus.
 */
export const deleteByChannel = async (deviceId: string, channel: string): Promise<boolean> => {
  const result = await pool.query(
    'DELETE FROM device_channels WHERE device_id = $1 AND channel = $2',
    [deviceId, channel],
  );

  return (result.rowCount ?? 0) > 0;
};
