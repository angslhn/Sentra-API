import { logger } from '@/helpers/logger.js';

import { runCommandExpiry } from '@/jobs/command-expiry.job.js';
import { runTelemetryCleanup } from '@/jobs/telemetry-cleanup.job.js';

/** Interval penandaan command kedaluwarsa: 1 menit. */
const COMMAND_EXPIRY_INTERVAL_MS = 60_000;

/** Interval pembersihan telemetri: 1 jam. */
const TELEMETRY_CLEANUP_INTERVAL_MS = 60 * 60_000;

/** Timer aktif; disimpan supaya bisa dihentikan saat shutdown. */
let timers: NodeJS.Timeout[] = [];

/**
 * Membungkus job agar kegagalan hanya dicatat ke log, tidak menjatuhkan proses.
 *
 * @param name - nama job untuk log.
 * @param job - fungsi job.
 * @returns fungsi pembungkus.
 */
const guarded = (name: string, job: () => Promise<number>): (() => void) => {
  return (): void => {
    void job().catch((err: unknown): void => {
      logger.error(`Job ${name} gagal.`, err);
    });
  };
};

/**
 * Menjalankan job berkala: command kedaluwarsa tiap menit dan pembersihan
 * telemetri tiap jam. Job langsung dijalankan sekali saat startup.
 *
 * @returns tidak ada.
 */
export const startJobs = (): void => {
  const expire = guarded('command-expiry', runCommandExpiry);
  const cleanup = guarded('telemetry-cleanup', runTelemetryCleanup);

  expire();
  cleanup();

  const expiryTimer = setInterval(expire, COMMAND_EXPIRY_INTERVAL_MS);
  const cleanupTimer = setInterval(cleanup, TELEMETRY_CLEANUP_INTERVAL_MS);

  // Timer job tidak boleh menahan proses saat shutdown.
  expiryTimer.unref();
  cleanupTimer.unref();

  timers = [expiryTimer, cleanupTimer];
};

/**
 * Menghentikan seluruh timer job. Dipanggil saat shutdown.
 *
 * @returns tidak ada.
 */
export const stopJobs = (): void => {
  for (const timer of timers) clearInterval(timer);

  timers = [];
};
