import { pool } from '@/lib/pg.js';

import type { CommandData, CommandStatus, CommandType } from '@/@types/globals.js';
import type { PoolClient } from 'pg';

/** Kolom command untuk response. */
const COLUMNS =
  'id, device_id, type, params, status, expires_at, created_at, sent_at, ack_at, failure_reason';

/** Command ringkas yang diklaim untuk dikirim ke perangkat. */
export type CommandClaimRow = {
  id: string;
  type: CommandType;
  params: Record<string, unknown>;
  expires_at: Date;
};

/**
 * Mengambil daftar command milik perangkat dengan filter status opsional.
 *
 * @param deviceId - ID perangkat.
 * @param options - status, batas, dan offset yang sudah divalidasi.
 * @returns command terbaru lebih dulu.
 */
export const listByDevice = async (
  deviceId: string,
  options: { status?: CommandStatus; limit: number; offset: number },
): Promise<CommandData[]> => {
  const values: unknown[] = [deviceId];
  const conditions: string[] = ['device_id = $1'];

  if (options.status !== undefined) {
    values.push(options.status);
    conditions.push(`status = $${values.length}`);
  }

  values.push(options.limit, options.offset);

  const result = await pool.query<CommandData>(
    `
      SELECT ${COLUMNS}
        FROM commands
       WHERE ${conditions.join(' AND ')}
       ORDER BY created_at DESC
       LIMIT $${values.length - 1} OFFSET $${values.length}
    `,
    values,
  );

  return result.rows;
};

/**
 * Mengambil satu command milik perangkat.
 *
 * @param id - ID command.
 * @param deviceId - ID perangkat.
 * @returns command, atau `undefined` bila tidak ada.
 */
export const findByIdAndDevice = async (
  id: string,
  deviceId: string,
): Promise<CommandData | undefined> => {
  const result = await pool.query<CommandData>(
    `
      SELECT ${COLUMNS}
        FROM commands
       WHERE id = $1 AND device_id = $2
    `,
    [id, deviceId],
  );

  return result.rows[0];
};

/**
 * Menambah command baru berstatus `pending`.
 *
 * @param client - client transaksi.
 * @param data - ID, perangkat, tipe, params, dan waktu kedaluwarsa.
 * @returns baris command yang baru dibuat.
 */
export const insert = async (
  client: PoolClient,
  data: {
    id: string;
    device_id: string;
    type: CommandType;
    params: Record<string, unknown>;
    expires_at: Date;
  },
): Promise<CommandData> => {
  const result = await client.query<CommandData>(
    `
      INSERT INTO commands (id, device_id, type, params, expires_at)
      VALUES ($1, $2, $3, $4::jsonb, $5)
      RETURNING ${COLUMNS}
    `,
    [data.id, data.device_id, data.type, JSON.stringify(data.params), data.expires_at],
  );

  const row = result.rows[0];

  if (!row) throw new Error('INSERT commands tidak mengembalikan baris');

  return row;
};

/**
 * Mengambil command pending yang belum kedaluwarsa dan langsung menandainya
 * `sent` dalam satu statement, sehingga dua request tidak mengambil command
 * yang sama.
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param limit - jumlah maksimum command per pengambilan.
 * @returns command yang berhasil diklaim.
 */
export const claimPending = async (
  client: PoolClient,
  deviceId: string,
  limit: number,
): Promise<CommandClaimRow[]> => {
  const result = await client.query<CommandClaimRow>(
    `
      UPDATE commands
         SET status = 'sent', sent_at = now()
       WHERE id IN (
         SELECT id
           FROM commands
          WHERE device_id = $1
            AND status = 'pending'
            AND expires_at > now()
          ORDER BY created_at
          LIMIT $2
          FOR UPDATE SKIP LOCKED
       )
       RETURNING id, type, params, expires_at
    `,
    [deviceId, limit],
  );

  return result.rows;
};

/**
 * Menandai command yang di-ack perangkat sebagai `done`. Ack untuk command
 * yang sudah selesai/kedaluwarsa diabaikan (idempoten).
 *
 * @param client - client transaksi.
 * @param deviceId - ID perangkat.
 * @param commandIds - ID command dari payload telemetri.
 * @returns baris command yang benar-benar berubah.
 */
export const markAcked = async (
  client: PoolClient,
  deviceId: string,
  commandIds: string[],
): Promise<CommandData[]> => {
  if (commandIds.length === 0) return [];

  const result = await client.query<CommandData>(
    `
      UPDATE commands
         SET status = 'done',
             ack_at = now()
       WHERE id = ANY($2::text[])
         AND device_id = $1
         AND status IN ('pending', 'sent')
       RETURNING ${COLUMNS}
    `,
    [deviceId, commandIds],
  );

  return result.rows;
};

/**
 * Menandai command yang sudah melewati `expires_at` sebagai `expired`.
 *
 * @returns jumlah command yang berubah.
 */
export const markExpired = async (): Promise<number> => {
  const result = await pool.query(
    `
      UPDATE commands
         SET status = 'expired'
       WHERE status IN ('pending', 'sent')
         AND expires_at <= now()
    `,
  );

  return result.rowCount ?? 0;
};
