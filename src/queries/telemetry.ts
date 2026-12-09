import { pool } from '@/lib/pg.js';

import type { PoolClient } from 'pg';

/** Baris telemetri yang dikembalikan untuk grafik/riwayat. */
export type TelemetryHistoryRow = {
  id: string;
  seq: number;
  recorded_at: Date;
  received_at: Date;
  window_ms: number;
  channels: Record<string, unknown>;
};

/** Filter riwayat telemetri yang sudah divalidasi. */
export type TelemetryHistoryFilter = {
  channel?: string;
  from?: string;
  to?: string;
  limit: number;
};

/**
 * Menyimpan satu paket telemetri. Konflik `(device_id, seq)` berarti paket yang
 * sama dikirim ulang, sehingga tidak menambah baris baru.
 *
 * @param client - client transaksi.
 * @param data - perangkat, seq, jendela, dan nilai channel yang sudah bersih.
 * @returns `true` bila baris baru benar-benar disimpan.
 */
export const insertPacket = async (
  client: PoolClient,
  data: {
    device_id: string;
    seq: number;
    window_ms: number;
    channels: Record<string, unknown>;
  },
): Promise<boolean> => {
  const result = await client.query(
    `
      INSERT INTO telemetry (device_id, seq, recorded_at, window_ms, channels)
      VALUES ($1, $2, now(), $3, $4::jsonb)
      ON CONFLICT (device_id, seq) DO NOTHING
    `,
    [data.device_id, data.seq, data.window_ms, JSON.stringify(data.channels)],
  );

  return (result.rowCount ?? 0) > 0;
};

/**
 * Mengambil riwayat telemetri satu perangkat dalam rentang waktu opsional.
 * Bila `channel` diisi, hanya baris yang memuat channel tersebut yang diambil.
 *
 * @param deviceId - ID perangkat.
 * @param filter - channel, rentang waktu, dan batas yang sudah divalidasi.
 * @returns baris telemetri terbaru lebih dulu.
 */
export const listHistory = async (
  deviceId: string,
  filter: TelemetryHistoryFilter,
): Promise<TelemetryHistoryRow[]> => {
  const values: unknown[] = [deviceId];
  const conditions: string[] = ['device_id = $1'];

  if (filter.channel !== undefined) {
    values.push(filter.channel);
    conditions.push(`channels ? $${values.length}`);
  }

  if (filter.from !== undefined) {
    values.push(filter.from);
    conditions.push(`recorded_at >= $${values.length}`);
  }

  if (filter.to !== undefined) {
    values.push(filter.to);
    conditions.push(`recorded_at <= $${values.length}`);
  }

  values.push(filter.limit);

  const result = await pool.query<TelemetryHistoryRow>(
    `
      SELECT id::text,
             seq::float8 AS seq,
             recorded_at,
             received_at,
             window_ms,
             channels
        FROM telemetry
       WHERE ${conditions.join(' AND ')}
       ORDER BY recorded_at DESC
       LIMIT $${values.length}
    `,
    values,
  );

  return result.rows;
};

/**
 * Menghapus telemetri yang lebih lama dari batas retensi. Dipanggil job
 * berkala; idempoten karena hanya bergantung pada waktu.
 *
 * @param retentionDays - jumlah hari retensi.
 * @returns jumlah baris yang dihapus.
 */
export const deleteExpired = async (retentionDays: number): Promise<number> => {
  const result = await pool.query(
    `
      DELETE FROM telemetry
       WHERE recorded_at < now() - make_interval(days => $1)
    `,
    [retentionDays],
  );

  return result.rowCount ?? 0;
};
