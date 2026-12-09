import { ResponseError } from '@/helpers/response-error.js';

import { withTransaction } from '@/lib/pg.js';
import * as CommandQuery from '@/queries/command.js';
import * as ChannelQuery from '@/queries/device-channel.js';
import * as DeviceStateQuery from '@/queries/device-state.js';
import * as DeviceQuery from '@/queries/device.js';
import * as TelemetryQuery from '@/queries/telemetry.js';
import { toCommandResponse, toDelivery } from '@/services/command.service.js';
import { broadcastCommand, broadcastTelemetry } from '@/websocket/hub.ws.js';
import * as Datetime from '@/utils/datetime.js';
import { isPlainObject } from '@/utils/object.js';

import type {
  AuthenticatedDevice,
  DeviceChannelData,
  DeviceStateData,
  TelemetryEnvelope,
  TelemetryIngestResult,
} from '@/@types/globals.js';
import type { TelemetryHistoryFilter, TelemetryHistoryRow } from '@/queries/telemetry.js';

/** Jumlah maksimum command yang dikirim pada satu response telemetri. */
const MAX_COMMANDS_PER_PACKET = 10;

/** Bentuk satu baris riwayat telemetri untuk response. */
export type TelemetryHistoryResponse = {
  seq: number;
  recorded_at: string;
  received_at: string;
  window_ms: number;
  channel?: string;
  value?: unknown;
  channels?: Record<string, unknown>;
};

/** Bentuk state perangkat untuk response. */
export type DeviceStateResponse = Omit<
  DeviceStateData,
  'desired_at' | 'reported_at' | 'updated_at'
> & {
  desired_at: string | null;
  reported_at: string | null;
  updated_at: string;
};

/**
 * Memeriksa dan menormalkan nilai channel sesuai metadata yang terdaftar.
 * Mengembalikan `undefined` bila nilai tidak sah, sehingga channel dilaporkan
 * sebagai `invalid_channels` tanpa menggagalkan seluruh paket.
 *
 * @param meta - metadata channel terdaftar.
 * @param raw - nilai mentah dari payload.
 * @returns nilai ternormalisasi, atau `undefined` bila tidak sah.
 */
const normalizeChannelValue = (
  meta: DeviceChannelData,
  raw: unknown,
): Record<string, unknown> | undefined => {
  if (!isPlainObject(raw)) return undefined;

  if (meta.kind === 'sensor') {
    const value = raw['v'];

    if (typeof value !== 'number' || !Number.isFinite(value)) return undefined;

    const normalized: Record<string, unknown> = { v: value };

    for (const key of ['avg', 'min', 'max'] as const) {
      const item = raw[key];

      if (item === undefined) continue;

      if (typeof item !== 'number' || !Number.isFinite(item)) return undefined;

      normalized[key] = item;
    }

    const count = raw['n'];

    if (count !== undefined) {
      if (typeof count !== 'number' || !Number.isSafeInteger(count) || count < 0) return undefined;

      normalized['n'] = count;
    }

    return normalized;
  }

  if (meta.kind === 'actuator') {
    const value = raw['v'];

    if (typeof value === 'boolean') return { v: value };

    // Perangkat boleh mengirim 1/0; API menormalkannya menjadi boolean.
    if (value === 1 || value === 0) return { v: value === 1 };

    return undefined;
  }

  if (meta.kind === 'event') {
    const event = raw['event'];

    if (typeof event !== 'string') return undefined;

    const trimmed = event.trim();

    if (trimmed.length === 0 || trimmed.length > 32) return undefined;

    return { event: trimmed };
  }

  const value = raw['v'];

  if (typeof value !== 'string') return undefined;

  const trimmed = value.trim();

  if (!meta.enum_values || !meta.enum_values.includes(trimmed)) return undefined;

  return { v: trimmed };
};

/**
 * Memastikan perangkat ada dan milik pengguna.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns tidak ada. Melempar 404 bila bukan milik pengguna.
 */
const assertDeviceOwned = async (deviceId: string, userId: string): Promise<void> => {
  const device = await DeviceQuery.findByIdAndOwner(deviceId, userId);

  if (!device) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');
};

/**
 * Memproses satu paket telemetri dari perangkat. Penyimpanan, update state,
 * ack command, dan pengambilan command dilakukan dalam satu transaksi supaya
 * konsisten. Paket dengan `seq` yang sama tidak menambah baris baru.
 *
 * @param device - perangkat terautentikasi dari middleware.
 * @param payload - amplop telemetri yang sudah divalidasi bentuknya.
 * @returns command untuk perangkat dan channel yang tidak dikenal/tidak sah.
 */
export const ingestTelemetry = async (
  device: AuthenticatedDevice,
  payload: TelemetryEnvelope,
): Promise<TelemetryIngestResult> => {
  if (payload.device_id !== device.device_id) {
    throw new ResponseError(
      400,
      'Input Tidak Valid',
      'device_id pada body tidak cocok dengan header perangkat.',
    );
  }

  const channels = await ChannelQuery.listByDevice(device.device_id);
  const channelMap = new Map<string, DeviceChannelData>(
    channels.map((item: DeviceChannelData): [string, DeviceChannelData] => [item.channel, item]),
  );

  const validChannels: Record<string, Record<string, unknown>> = {};
  const unknownChannels = new Set<string>();
  const invalidChannels = new Set<string>();

  for (const [channel, raw] of Object.entries(payload.channels)) {
    const meta = channelMap.get(channel);

    if (!meta) {
      unknownChannels.add(channel);
      continue;
    }

    const normalized = normalizeChannelValue(meta, raw);

    if (!normalized) {
      invalidChannels.add(channel);
      continue;
    }

    validChannels[channel] = normalized;
  }

  const result = await withTransaction(
    async (
      client,
    ): Promise<{
      inserted: boolean;
      acked: Awaited<ReturnType<typeof CommandQuery.markAcked>>;
      claimed: Awaited<ReturnType<typeof CommandQuery.claimPending>>;
    }> => {
      await DeviceQuery.touchOnTelemetry(client, device.device_id, payload.seq);

      let inserted = false;

      if (Object.keys(validChannels).length > 0) {
        inserted = await TelemetryQuery.insertPacket(client, {
          device_id: device.device_id,
          seq: payload.seq,
          window_ms: payload.window_ms,
          channels: validChannels,
        });
      }

      // State hanya diperbarui untuk paket baru; paket duplikat tidak boleh
      // menimpa nilai yang lebih baru.
      if (inserted) {
        for (const [channel, value] of Object.entries(validChannels)) {
          const meta = channelMap.get(channel);

          if (!meta) continue;

          if (meta.kind === 'actuator' || meta.kind === 'status') {
            await DeviceStateQuery.upsertReported(client, device.device_id, channel, value['v']);
          }
        }
      }

      const acked = await CommandQuery.markAcked(client, device.device_id, payload.acks);
      const claimed = await CommandQuery.claimPending(
        client,
        device.device_id,
        MAX_COMMANDS_PER_PACKET,
      );

      return { inserted, acked, claimed };
    },
  );

  if (result.inserted) {
    broadcastTelemetry(device.user_id, device.device_id, {
      seq: payload.seq,
      recorded_at: new Date().toISOString(),
      channels: validChannels,
    });
  }

  for (const command of result.acked) {
    broadcastCommand(device.user_id, device.device_id, toCommandResponse(command));
  }

  return {
    server_time: new Date().toISOString(),
    commands: result.claimed.map(toDelivery),
    ...(unknownChannels.size === 0
      ? {}
      : {
          unknown_channels: [...unknownChannels].sort((a: string, b: string): number =>
            a.localeCompare(b),
          ),
        }),
    ...(invalidChannels.size === 0
      ? {}
      : {
          invalid_channels: [...invalidChannels].sort((a: string, b: string): number =>
            a.localeCompare(b),
          ),
        }),
  };
};

/**
 * Mengambil riwayat telemetri satu perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param filter - channel, rentang waktu, dan batas.
 * @returns riwayat telemetri terbaru lebih dulu.
 */
export const getTelemetryHistory = async (
  deviceId: string,
  userId: string,
  filter: TelemetryHistoryFilter,
): Promise<TelemetryHistoryResponse[]> => {
  await assertDeviceOwned(deviceId, userId);

  const rows = await TelemetryQuery.listHistory(deviceId, filter);

  return rows.map((row: TelemetryHistoryRow): TelemetryHistoryResponse => {
    const base = {
      seq: row.seq,
      recorded_at: Datetime.toIsoUtc(row.recorded_at),
      received_at: Datetime.toIsoUtc(row.received_at),
      window_ms: row.window_ms,
    };

    if (filter.channel === undefined) return { ...base, channels: row.channels };

    return {
      ...base,
      channel: filter.channel,
      value: row.channels[filter.channel] ?? null,
    };
  });
};

/**
 * Mengambil state terakhir channel stateful milik perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns daftar state channel.
 */
export const getDeviceStates = async (
  deviceId: string,
  userId: string,
): Promise<DeviceStateResponse[]> => {
  await assertDeviceOwned(deviceId, userId);

  const rows = await DeviceStateQuery.listByDevice(deviceId);

  return rows.map((row: DeviceStateData): DeviceStateResponse => ({
    ...row,
    desired_at: Datetime.toIsoUtcOrNull(row.desired_at),
    reported_at: Datetime.toIsoUtcOrNull(row.reported_at),
    updated_at: Datetime.toIsoUtc(row.updated_at),
  }));
};
