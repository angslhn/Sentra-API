import { env } from '@/config/env.js';
import { isUniqueViolation } from '@/helpers/postgres-error.js';
import { ResponseError } from '@/helpers/response-error.js';

import { withTransaction } from '@/lib/pg.js';
import * as CommandQuery from '@/queries/command.js';
import * as ChannelQuery from '@/queries/device-channel.js';
import * as DeviceStateQuery from '@/queries/device-state.js';
import * as DeviceQuery from '@/queries/device.js';
import { broadcastCommand } from '@/websocket/hub.ws.js';

import type {
  CommandData,
  CommandDelivery,
  CreateCommandInput,
  DeviceChannelData,
} from '@/@types/globals.js';
import type { CommandClaimRow } from '@/queries/command.js';
import * as Datetime from '@/utils/datetime.js';
import * as Generator from '@/utils/generator.js';

/** Bentuk command yang dikirim ke response. */
export type CommandResponse = Omit<
  CommandData,
  'expires_at' | 'created_at' | 'sent_at' | 'ack_at'
> & {
  expires_at: string;
  created_at: string;
  sent_at: string | null;
  ack_at: string | null;
};

/** Batas percobaan ulang ID command bila terjadi tabrakan acak. */
const COMMAND_ID_RETRY_LIMIT = 3;

/**
 * Mengubah baris command menjadi bentuk response.
 *
 * @param row - baris command.
 * @returns command dengan waktu ISO string UTC.
 */
export const toCommandResponse = (row: CommandData): CommandResponse => ({
  ...row,
  expires_at: Datetime.toIsoUtc(row.expires_at),
  created_at: Datetime.toIsoUtc(row.created_at),
  sent_at: Datetime.toIsoUtcOrNull(row.sent_at),
  ack_at: Datetime.toIsoUtcOrNull(row.ack_at),
});

/**
 * Mengubah command yang diklaim menjadi bentuk yang dikirim ke perangkat.
 *
 * @param row - baris hasil klaim.
 * @returns command ringkas untuk response telemetri.
 */
export const toDelivery = (row: CommandClaimRow): CommandDelivery => ({
  id: row.id,
  type: row.type,
  params: row.params,
  expires_at: Datetime.toIsoUtc(row.expires_at),
});

/**
 * Memastikan perangkat ada dan milik pengguna.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns baris perangkat.
 */
const requireOwnedDevice = async (
  deviceId: string,
  userId: string,
): Promise<{ is_active: boolean }> => {
  const device = await DeviceQuery.findByIdAndOwner(deviceId, userId);

  if (!device) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');

  return device;
};

/**
 * Mengambil metadata channel yang dirujuk params command.
 *
 * @param deviceId - ID perangkat.
 * @param channel - nama channel dari params.
 * @returns metadata channel.
 */
const requireChannel = async (deviceId: string, channel: string): Promise<DeviceChannelData> => {
  const row = await ChannelQuery.findByDeviceAndChannel(deviceId, channel);

  if (!row) throw new ResponseError(400, 'Input Tidak Valid', 'Channel tidak ditemukan.');

  return row;
};

/**
 * Memeriksa aturan channel per tipe command. Semua keputusan tipe/arah channel
 * ditegakkan di sini, bukan hanya di UI.
 *
 * @param deviceId - ID perangkat.
 * @param input - command yang sudah divalidasi.
 * @returns channel stateful yang perlu diperbarui, atau `undefined`.
 */
const assertCommandTargets = async (
  deviceId: string,
  input: CreateCommandInput,
): Promise<DeviceChannelData | undefined> => {
  switch (input.type) {
    case 'relay.set': {
      const channel = await requireChannel(deviceId, String(input.params['channel']));

      if (channel.kind !== 'actuator') {
        throw new ResponseError(
          400,
          'Input Tidak Valid',
          'Command relay.set hanya untuk channel aktuator.',
        );
      }

      return channel;
    }

    case 'door.set': {
      const channelName = input.params['channel'];

      if (typeof channelName !== 'string') return undefined;

      const channel = await requireChannel(deviceId, channelName);

      if (channel.kind !== 'actuator') {
        throw new ResponseError(
          400,
          'Input Tidak Valid',
          'Command door.set hanya untuk channel aktuator.',
        );
      }

      return channel;
    }

    case 'button.press': {
      const channel = await requireChannel(deviceId, String(input.params['channel']));

      if (
        channel.kind !== 'event' ||
        (channel.direction !== 'out' && channel.direction !== 'both')
      ) {
        throw new ResponseError(
          400,
          'Input Tidak Valid',
          'Command button.press hanya untuk channel tombol arah out/both.',
        );
      }

      return undefined;
    }

    case 'schedule.set': {
      const channel = await requireChannel(deviceId, String(input.params['channel']));

      if (channel.kind !== 'actuator') {
        throw new ResponseError(
          400,
          'Input Tidak Valid',
          'Command schedule.set hanya untuk channel aktuator.',
        );
      }

      return channel;
    }

    case 'alarm.reset':
      return undefined;
  }
};

/**
 * Membuat command baru untuk perangkat milik pengguna. Command disimpan
 * `pending`; perangkat mengambilnya pada response telemetri berikutnya.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param input - tipe dan params yang sudah divalidasi.
 * @returns command yang baru dibuat.
 */
export const createCommand = async (
  deviceId: string,
  userId: string,
  input: CreateCommandInput,
): Promise<CommandResponse> => {
  const device = await requireOwnedDevice(deviceId, userId);

  if (!device.is_active) {
    throw new ResponseError(409, 'Perangkat Nonaktif', 'Perangkat sedang nonaktif.');
  }

  const statefulChannel = await assertCommandTargets(deviceId, input);
  const expiresAt = new Date(Date.now() + env.commandTtlSeconds * 1000);

  for (let attempt = 1; attempt <= COMMAND_ID_RETRY_LIMIT; attempt += 1) {
    const id = `cmd_${Generator.randomHex(8)}`;

    try {
      const created = await withTransaction(async (client): Promise<CommandData> => {
        const row = await CommandQuery.insert(client, {
          id,
          device_id: deviceId,
          type: input.type,
          params: input.params,
          expires_at: expiresAt,
        });

        if (statefulChannel && (input.type === 'relay.set' || input.type === 'door.set')) {
          await DeviceStateQuery.upsertDesired(
            client,
            deviceId,
            statefulChannel.channel,
            input.params['value'],
          );
        }

        return row;
      });

      const response = toCommandResponse(created);

      broadcastCommand(userId, deviceId, response);

      return response;
    } catch (err: unknown) {
      if (isUniqueViolation(err, 'commands_pkey') && attempt < COMMAND_ID_RETRY_LIMIT) continue;

      throw err;
    }
  }

  throw new ResponseError(500, 'Kesalahan Server', 'Gagal membuat ID command.');
};

/**
 * Mengambil daftar command milik perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param options - filter status, batas, dan offset.
 * @returns daftar command.
 */
export const listCommands = async (
  deviceId: string,
  userId: string,
  options: Parameters<typeof CommandQuery.listByDevice>[1],
): Promise<CommandResponse[]> => {
  await requireOwnedDevice(deviceId, userId);

  const rows = await CommandQuery.listByDevice(deviceId, options);

  return rows.map(toCommandResponse);
};

/**
 * Mengambil satu command milik perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param commandId - ID command.
 * @returns command. Melempar 404 bila tidak ada.
 */
export const getCommand = async (
  deviceId: string,
  userId: string,
  commandId: string,
): Promise<CommandResponse> => {
  await requireOwnedDevice(deviceId, userId);

  const row = await CommandQuery.findByIdAndDevice(commandId, deviceId);

  if (!row) throw new ResponseError(404, 'Tidak Ditemukan', 'Command tidak ditemukan.');

  return toCommandResponse(row);
};
