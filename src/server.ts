import { createServer } from 'node:http';

import { app } from '@/app.js';
import { env } from '@/config/env.js';
import { logger } from '@/helpers/logger.js';
import { startJobs, stopJobs } from '@/jobs/scheduler.js';
import { closePool, verifyConnection } from '@/lib/pg.js';
import { closeWebSocketServer } from '@/lib/ws.js';
import { attachWebSocket } from '@/websocket/hub.ws.js';

/** Batas waktu menunggu request yang sedang berjalan selesai saat shutdown. */
const SHUTDOWN_TIMEOUT_MS = 10_000;

const server = createServer(app);

let isShuttingDown = false;

/**
 * Menutup server HTTP dan pool database, lalu mengakhiri proses. Dipanggil
 * dari sinyal sistem maupun error tingkat proses.
 *
 * @param reason - pemicu shutdown (nama sinyal atau jenis error).
 * @param exitCode - kode keluar proses.
 * @returns tidak ada.
 */
const shutdown = async (reason: string, exitCode = 0): Promise<void> => {
  if (isShuttingDown) return;

  isShuttingDown = true;

  logger.info('Menutup server.', { reason });

  stopJobs();

  try {
    await closeWebSocketServer();
  } catch (err: unknown) {
    logger.error('Gagal menutup server WebSocket.', err);
  }

  const forceExit = setTimeout((): void => {
    logger.warn('Batas waktu shutdown terlampaui; koneksi diputus paksa.');
    server.closeAllConnections();
    process.exit(1);
  }, SHUTDOWN_TIMEOUT_MS);

  // Timer pengaman tidak boleh menahan proses bila shutdown selesai lebih cepat.
  forceExit.unref();

  await new Promise<void>((resolve: () => void): void => {
    server.close((closeErr?: Error): void => {
      if (closeErr) {
        const code = (closeErr as NodeJS.ErrnoException).code;

        if (code !== 'ERR_SERVER_NOT_RUNNING') {
          logger.error('Gagal menutup server HTTP.', closeErr);
        }
      }

      resolve();
    });

    // Koneksi keep-alive yang idle tidak boleh menahan shutdown.
    server.closeIdleConnections();
  });

  clearTimeout(forceExit);

  try {
    await closePool();
  } catch (err: unknown) {
    logger.error('Gagal menutup pool database.', err);
    exitCode = 1;
  }

  process.exit(exitCode);
};

/**
 * Menjalankan server setelah memastikan database dapat dijangkau. Bila
 * koneksi gagal, proses tidak melanjutkan listen (fail fast).
 *
 * @returns tidak ada.
 */
const start = async (): Promise<void> => {
  try {
    await verifyConnection();
  } catch (err: unknown) {
    logger.error('Database tidak dapat dijangkau; server tidak dijalankan.', err);

    try {
      await closePool();
    } catch (closeErr: unknown) {
      logger.error('Gagal menutup pool database.', closeErr);
    }

    process.exitCode = 1;
    return;
  }

  server.listen(env.port, (): void => {
    logger.info('Server siap menerima request.', {
      port: env.port,
      nodeEnv: env.nodeEnv,
    });

    startJobs();
  });
};

attachWebSocket(server);

server.on('error', (err: Error): void => {
  logger.error('Server HTTP gagal.', err);
  void shutdown('server-error', 1);
});

process.on('SIGTERM', (): void => {
  void shutdown('SIGTERM');
});

process.on('SIGINT', (): void => {
  void shutdown('SIGINT');
});

process.on('unhandledRejection', (reason: unknown): void => {
  logger.error('Promise ditolak tanpa penanganan.', reason);
  void shutdown('unhandledRejection', 1);
});

process.on('uncaughtException', (err: Error): void => {
  logger.error('Exception tidak tertangkap.', err);
  void shutdown('uncaughtException', 1);
});

void start();
