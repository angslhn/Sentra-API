import { WebSocketServer } from 'ws';

/**
 * Server WebSocket satu arah untuk dashboard. Instansiasi `noServer` supaya
 * upgrade HTTP bisa diotorisasi dulu (JWT saat handshake) sebelum koneksi
 * diserahkan ke `ws`.
 */
export const wss = new WebSocketServer({ noServer: true, maxPayload: 16 * 1024 });

/**
 * Menutup seluruh koneksi WebSocket dan server-nya. Dipanggil saat shutdown.
 *
 * @returns tidak ada.
 */
export const closeWebSocketServer = async (): Promise<void> => {
  for (const client of wss.clients) client.terminate();

  await new Promise<void>((resolve: () => void): void => {
    wss.close((): void => resolve());
  });
};
