import { env } from '@/config/env.js';
import { logger } from '@/helpers/logger.js';

import { pool } from '@/lib/pg.js';
import * as TelemetryQuery from '@/queries/telemetry.js';

/** Kunci advisory agar job tidak berjalan ganda di beberapa instance. */
const LOCK_KEY = 731_001;

/**
 * Menghapus telemetri yang lebih lama dari batas retensi. Aman dijalankan
 * berulang; advisory lock mencegah dua instance menjalankan job bersamaan.
 *
 * @returns jumlah baris yang dihapus (0 bila kunci tidak didapat).
 */
export const runTelemetryCleanup = async (): Promise<number> => {
  const lock = await pool.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [
    LOCK_KEY,
  ]);

  if (!lock.rows[0]?.locked) return 0;

  try {
    const deleted = await TelemetryQuery.deleteExpired(env.telemetryRetentionDays);

    if (deleted > 0) {
      logger.info('Telemetri lama dibersihkan.', { deleted });
    }

    return deleted;
  } finally {
    await pool.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
  }
};
