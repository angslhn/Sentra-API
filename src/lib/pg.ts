import { Pool, type PoolClient } from 'pg';

import { env } from '@/config/env.js';
import { logger } from '@/helpers/logger.js';

/**
 * Pool koneksi PostgreSQL bersama. Batas koneksi disesuaikan dengan mesin demo
 * (4 vCPU / 8 GiB); angka ini masih longgar untuk satu proses API.
 */
export const pool = new Pool({
  connectionString: env.databaseUrl,
  application_name: 'sentra-api',
  max: 10,
  idleTimeoutMillis: 30_000,
  connectionTimeoutMillis: 10_000,
});

// Tanpa listener ini, error dari koneksi idle akan menjatuhkan proses.
pool.on('error', (err: Error): void => {
  logger.error('Koneksi PostgreSQL idle gagal.', err);
});

/**
 * Memastikan database bisa dijangkau saat startup. Dipanggil dari entry point
 * supaya kesalahan konfigurasi ketahuan sebelum server menerima request.
 *
 * @returns tidak ada; melempar error bila koneksi gagal.
 */
export const verifyConnection = async (): Promise<void> => {
  await pool.query('SELECT 1');
};

/**
 * Menjalankan beberapa query dalam satu transaksi: COMMIT bila sukses,
 * ROLLBACK bila ada exception (exception dilempar ulang ke pemanggil).
 *
 * @param work - fungsi yang menerima client transaksi; semua query di dalamnya
 * WAJIB memakai client ini, bukan `pool`.
 * @returns nilai kembalian `work`.
 */
export const withTransaction = async <T>(work: (client: PoolClient) => Promise<T>): Promise<T> => {
  const client = await pool.connect();

  // Bila ROLLBACK gagal, koneksi tidak layak dikembalikan ke pool.
  let destroyClient = false;

  try {
    await client.query('BEGIN');

    const result = await work(client);

    await client.query('COMMIT');

    return result;
  } catch (err: unknown) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackErr: unknown) {
      destroyClient = true;
      logger.error('Rollback transaksi gagal; koneksi akan dibuang.', rollbackErr);
    }

    throw err;
  } finally {
    client.release(destroyClient);
  }
};

/**
 * Menutup seluruh koneksi pool. Dipakai saat server berhenti agar proses tidak
 * menunggu koneksi idle.
 *
 * @returns tidak ada.
 */
export const closePool = async (): Promise<void> => {
  await pool.end();
};
