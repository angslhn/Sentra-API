import { WebSocket, type RawData } from 'ws';

import { env } from '@/config/env.js';
import { logger } from '@/helpers/logger.js';
import { verifyAccessToken } from '@/lib/jwt.js';
import { wss } from '@/lib/ws.js';
import * as DeviceQuery from '@/queries/device.js';

import type { IncomingMessage, Server } from 'node:http';
import type { Duplex } from 'node:stream';

/** State per koneksi: pengguna pemilik dan perangkat yang dilanggan. */
type ClientState = {
  userId: string;
  deviceIds: Set<string>;
};

/** Batas jumlah perangkat yang boleh dilanggan satu koneksi. */
const MAX_SUBSCRIPTIONS = 100;

/** Interval ping untuk membuang koneksi yang tidak aktif. */
const HEARTBEAT_INTERVAL_MS = 30_000;

/** Peta koneksi aktif; hanya state koneksi, bukan data yang harus bertahan. */
const clients = new Map<WebSocket, ClientState>();

/**
 * Mengambil JWT dari header handshake. Browser tidak bisa menyetel header
 * `Authorization` pada WebSocket, jadi token juga diterima sebagai subprotokol
 * kedua: `new WebSocket(url, ['sentra', token])`. Token tidak ditaruh di URL.
 *
 * @param req - request upgrade.
 * @returns token, atau `undefined` bila tidak ada.
 */
const extractToken = (req: IncomingMessage): string | undefined => {
  const header = req.headers['authorization'];
  const bearer =
    typeof header === 'string' && header.startsWith('Bearer ') ? header.slice(7) : undefined;

  if (bearer) return bearer;

  const protocolHeader = req.headers['sec-websocket-protocol'];

  if (typeof protocolHeader !== 'string') return undefined;

  const protocols = protocolHeader
    .split(',')
    .map((item: string): string => item.trim())
    .filter((item: string): boolean => item.length > 0);

  const markerIndex = protocols.indexOf('sentra');

  if (markerIndex === -1) return undefined;

  return protocols[markerIndex + 1];
};

/**
 * Mengirim pesan JSON ke satu koneksi bila masih terbuka.
 *
 * @param socket - koneksi WebSocket.
 * @param payload - objek yang akan diserialisasi.
 * @returns tidak ada.
 */
const send = (socket: WebSocket, payload: Record<string, unknown>): void => {
  if (socket.readyState === WebSocket.OPEN) socket.send(JSON.stringify(payload));
};

/**
 * Menangani pesan dari dashboard. Hanya langganan/berhenti langganan yang
 * diterima; semua aksi tetap lewat REST.
 *
 * @param socket - koneksi WebSocket.
 * @param state - state koneksi.
 * @param raw - data mentah dari client.
 * @returns tidak ada.
 */
const handleMessage = async (
  socket: WebSocket,
  state: ClientState,
  raw: RawData,
): Promise<void> => {
  let parsed: unknown;

  try {
    parsed = JSON.parse(raw.toString());
  } catch {
    send(socket, { type: 'error', message: 'Pesan harus berupa JSON.' });
    return;
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    send(socket, { type: 'error', message: 'Pesan harus berupa objek.' });
    return;
  }

  const message = parsed as Record<string, unknown>;
  const type = message['type'];

  if (type !== 'subscribe' && type !== 'unsubscribe') {
    send(socket, { type: 'error', message: 'Tipe pesan tidak didukung.' });
    return;
  }

  const rawIds = message['device_ids'];

  if (!Array.isArray(rawIds) || rawIds.length > MAX_SUBSCRIPTIONS) {
    send(socket, { type: 'error', message: 'device_ids harus berupa array.' });
    return;
  }

  const requested = rawIds.filter((item: unknown): item is string => typeof item === 'string');

  // Otorisasi dicek saat langganan, bukan hanya saat koneksi dibuka.
  const owned = await DeviceQuery.filterOwnedIds(state.userId, requested);

  if (type === 'subscribe') {
    for (const deviceId of owned) state.deviceIds.add(deviceId);
  } else {
    for (const deviceId of owned) state.deviceIds.delete(deviceId);
  }

  send(socket, {
    type: type === 'subscribe' ? 'subscribed' : 'unsubscribed',
    device_ids: [...state.deviceIds],
  });
};

/**
 * Mendaftarkan koneksi baru setelah handshake lolos autentikasi.
 *
 * @param socket - koneksi WebSocket.
 * @param userId - ID pengguna pemilik token.
 * @returns tidak ada.
 */
const registerClient = (socket: WebSocket, userId: string): void => {
  const state: ClientState = { userId, deviceIds: new Set<string>() };
  clients.set(socket, state);

  let isAlive = true;

  const heartbeat = setInterval((): void => {
    if (!isAlive) {
      socket.terminate();
      return;
    }

    isAlive = false;
    socket.ping();
  }, HEARTBEAT_INTERVAL_MS);

  // Timer tidak boleh menahan proses saat server shutdown.
  heartbeat.unref();

  socket.on('pong', (): void => {
    isAlive = true;
  });

  socket.on('message', (raw: RawData): void => {
    void handleMessage(socket, state, raw).catch((err: unknown): void => {
      logger.error('Pesan WebSocket gagal diproses.', err);
    });
  });

  const cleanup = (): void => {
    clearInterval(heartbeat);
    clients.delete(socket);
  };

  socket.on('close', cleanup);
  socket.on('error', cleanup);

  send(socket, { type: 'ready' });
};

/**
 * Memasang handler upgrade WebSocket pada server HTTP. Path yang diterima
 * hanya `/ws`; handshake tanpa token valid ditolak sebelum koneksi dibuat.
 *
 * @param server - server HTTP milik aplikasi.
 * @returns tidak ada.
 */
export const attachWebSocket = (server: Server): void => {
  server.on('upgrade', (req: IncomingMessage, socket: Duplex, head: Buffer): void => {
    const url = new URL(req.url ?? '/', 'http://localhost');

    if (url.pathname !== '/ws') {
      socket.destroy();
      return;
    }

    try {
      const token = extractToken(req);

      if (!token) throw new Error('Token WebSocket tidak ditemukan.');

      const user = verifyAccessToken(token, env.jwtSecret);

      wss.handleUpgrade(req, socket, head, (ws: WebSocket): void => {
        registerClient(ws, user.id);
      });
    } catch {
      // Pesan sengaja generik; alasan detail tidak dikirim ke client.
      socket.write('HTTP/1.1 401 Unauthorized\r\nConnection: close\r\n\r\n');
      socket.destroy();
    }
  });
};

/**
 * Mengirim event ke koneksi dashboard yang berlangganan perangkat tersebut.
 * Koneksi tanpa langganan tidak menerima apa pun.
 *
 * @param userId - pemilik perangkat.
 * @param deviceId - ID perangkat sumber event.
 * @param payload - isi event (wajib punya `type`).
 * @returns tidak ada.
 */
const broadcast = (userId: string, deviceId: string, payload: Record<string, unknown>): void => {
  const message = JSON.stringify({ ...payload, device_id: deviceId });

  for (const [socket, state] of clients) {
    if (state.userId !== userId) continue;
    if (!state.deviceIds.has(deviceId)) continue;
    if (socket.readyState === WebSocket.OPEN) socket.send(message);
  }
};

/**
 * Menyiarkan paket telemetri yang baru disimpan.
 *
 * @param userId - pemilik perangkat.
 * @param deviceId - ID perangkat.
 * @param data - seq, waktu, dan nilai channel.
 * @returns tidak ada.
 */
export const broadcastTelemetry = (
  userId: string,
  deviceId: string,
  data: { seq: number; recorded_at: string; channels: Record<string, unknown> },
): void => {
  broadcast(userId, deviceId, { type: 'telemetry', ...data });
};

/**
 * Menyiarkan perubahan status command (dibuat, dikirim, atau di-ack).
 *
 * @param userId - pemilik perangkat.
 * @param deviceId - ID perangkat.
 * @param command - command dalam bentuk response.
 * @returns tidak ada.
 */
export const broadcastCommand = (userId: string, deviceId: string, command: object): void => {
  broadcast(userId, deviceId, { type: 'command', command });
};
