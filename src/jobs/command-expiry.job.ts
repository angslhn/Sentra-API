import { logger } from '@/helpers/logger.js';

import { pool } from '@/lib/pg.js';
import * as CommandQuery from '@/queries/command.js';

/** Kunci advisory agar job tidak berjalan ganda di beberapa instance. */
const LOCK_KEY = 731_002;

/**
 * Menandai command yang melewati `expires_at` sebagai `expired`. Aman
 * dijalankan berulang; advisory lock mencegah dua instance menjalankan job
 * bersamaan.
 *
 * @returns jumlah command yang berubah (0 bila kunci tidak didapat).
 */
export const runCommandExpiry = async (): Promise<number> => {
  const lock = await pool.query<{ locked: boolean }>('SELECT pg_try_advisory_lock($1) AS locked', [
    LOCK_KEY,
  ]);

  if (!lock.rows[0]?.locked) return 0;

  try {
    const expired = await CommandQuery.markExpired();

    if (expired > 0) {
      logger.info('Command kedaluwarsa ditandai.', { expired });
    }

    return expired;
  } finally {
    await pool.query('SELECT pg_advisory_unlock($1)', [LOCK_KEY]);
  }
};
