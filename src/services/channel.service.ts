import { isUniqueViolation } from '@/helpers/postgres-error.js';
import { ResponseError } from '@/helpers/response-error.js';

import { withTransaction } from '@/lib/pg.js';
import * as ChannelQuery from '@/queries/device-channel.js';
import * as DeviceStateQuery from '@/queries/device-state.js';
import * as DeviceQuery from '@/queries/device.js';
import * as ChannelValidator from '@/validators/channel.validator.js';
import * as Datetime from '@/utils/datetime.js';

import type { CreateChannelInput, DeviceChannelData, DeviceStateData } from '@/@types/globals.js';

/** Bentuk channel yang dikirim ke response. */
export type ChannelResponse = Omit<DeviceChannelData, 'created_at' | 'updated_at'> & {
  created_at: string;
  updated_at: string;
};

/**
 * Mengubah baris channel menjadi bentuk response.
 *
 * @param row - baris channel.
 * @returns channel dengan waktu ISO string UTC.
 */
const toChannelResponse = (row: DeviceChannelData): ChannelResponse => ({
  ...row,
  created_at: Datetime.toIsoUtc(row.created_at),
  updated_at: Datetime.toIsoUtc(row.updated_at),
});

/**
 * Memastikan perangkat ada dan milik pengguna sebelum channel disentuh.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns tidak ada. Melempar 404 bila perangkat bukan milik pengguna.
 */
const assertDeviceOwned = async (deviceId: string, userId: string): Promise<void> => {
  const device = await DeviceQuery.findByIdAndOwner(deviceId, userId);

  if (!device) throw new ResponseError(404, 'Tidak Ditemukan', 'Perangkat tidak ditemukan.');
};

/**
 * Mengambil daftar channel milik perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @returns daftar channel.
 */
export const listChannels = async (
  deviceId: string,
  userId: string,
): Promise<ChannelResponse[]> => {
  await assertDeviceOwned(deviceId, userId);

  const rows = await ChannelQuery.listByDevice(deviceId);

  return rows.map(toChannelResponse);
};

/**
 * Mengambil satu channel milik perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param channel - nama channel.
 * @returns channel. Melempar 404 bila tidak ada.
 */
export const getChannel = async (
  deviceId: string,
  userId: string,
  channel: string,
): Promise<ChannelResponse> => {
  await assertDeviceOwned(deviceId, userId);

  const row = await ChannelQuery.findByDeviceAndChannel(deviceId, channel);

  if (!row) throw new ResponseError(404, 'Tidak Ditemukan', 'Channel tidak ditemukan.');

  return toChannelResponse(row);
};

/**
 * Menambah channel baru pada perangkat milik pengguna.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param input - konfigurasi channel yang sudah divalidasi.
 * @returns channel yang baru dibuat.
 */
export const createChannel = async (
  deviceId: string,
  userId: string,
  input: CreateChannelInput,
): Promise<ChannelResponse> => {
  await assertDeviceOwned(deviceId, userId);

  const existingChannel = await ChannelQuery.findByDeviceAndChannel(deviceId, input.channel);

  if (existingChannel) {
    throw new ResponseError(409, 'Channel Sudah Ada', 'Channel tersebut sudah terdaftar.');
  }

  const existingKey = await ChannelQuery.findByDeviceAndKey(deviceId, input.key);

  if (existingKey) {
    throw new ResponseError(409, 'Key Sudah Dipakai', 'Key channel sudah dipakai perangkat ini.');
  }

  try {
    const created = await ChannelQuery.insert(deviceId, input);

    return toChannelResponse(created);
  } catch (err: unknown) {
    if (
      isUniqueViolation(err, 'device_channels_pkey') ||
      isUniqueViolation(err, 'device_channels_key_unique')
    ) {
      throw new ResponseError(409, 'Channel Sudah Ada', 'Channel atau key sudah dipakai.');
    }

    throw err;
  }
};

/**
 * Memeriksa nilai state aktif terhadap daftar enum baru. Nilai yang masih
 * dipakai sebagai desired/reported state tidak boleh dihapus dari daftar.
 *
 * @param state - state channel saat ini, atau `undefined`.
 * @param enumValues - daftar nilai status baru.
 * @returns tidak ada. Melempar 409 bila ada nilai aktif yang hilang.
 */
const assertEnumStillCoversState = (
  state: DeviceStateData | undefined,
  enumValues: string[],
): void => {
  if (!state) return;

  const activeValues = [state.desired_value, state.reported_value].filter(
    (value: unknown): value is string => typeof value === 'string',
  );

  const missing = activeValues.filter((value: string): boolean => !enumValues.includes(value));

  if (missing.length > 0) {
    throw new ResponseError(
      409,
      'Nilai Status Masih Dipakai',
      `Nilai status berikut masih aktif dan tidak boleh dihapus: ${[...new Set(missing)].join(', ')}.`,
    );
  }
};

/**
 * Mengubah channel. Body divalidasi terhadap konfigurasi yang sudah ada agar
 * kombinasi kind/data_type/widget tetap konsisten. Bila jenis channel berubah,
 * state lama dihapus karena tidak lagi bermakna.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param channel - nama channel.
 * @param body - `req.body` mentah; divalidasi di sini karena butuh data lama.
 * @returns channel setelah diubah.
 */
export const updateChannel = async (
  deviceId: string,
  userId: string,
  channel: string,
  body: unknown,
): Promise<ChannelResponse> => {
  await assertDeviceOwned(deviceId, userId);

  const existing = await ChannelQuery.findByDeviceAndChannel(deviceId, channel);

  if (!existing) throw new ResponseError(404, 'Tidak Ditemukan', 'Channel tidak ditemukan.');

  const input = ChannelValidator.validateUpdate(body, existing);

  if (existing.kind === 'status' && input.kind === 'status' && input.enum_values) {
    const state = await DeviceStateQuery.findByDeviceAndChannel(deviceId, channel);

    assertEnumStillCoversState(state, input.enum_values);
  }

  try {
    const updated = await withTransaction(
      async (client): Promise<DeviceChannelData | undefined> => {
        const row = await ChannelQuery.update(client, deviceId, channel, input);

        if (row && existing.kind !== input.kind) {
          await DeviceStateQuery.deleteByChannel(client, deviceId, channel);
        }

        return row;
      },
    );

    if (!updated) throw new ResponseError(404, 'Tidak Ditemukan', 'Channel tidak ditemukan.');

    return toChannelResponse(updated);
  } catch (err: unknown) {
    if (isUniqueViolation(err, 'device_channels_key_unique')) {
      throw new ResponseError(409, 'Key Sudah Dipakai', 'Key channel sudah dipakai perangkat ini.');
    }

    throw err;
  }
};

/**
 * Menghapus channel milik perangkat.
 *
 * @param deviceId - ID perangkat.
 * @param userId - ID pengguna dari sesi.
 * @param channel - nama channel.
 * @returns tidak ada. Melempar 404 bila tidak ada.
 */
export const deleteChannel = async (
  deviceId: string,
  userId: string,
  channel: string,
): Promise<void> => {
  await assertDeviceOwned(deviceId, userId);

  const deleted = await ChannelQuery.deleteByChannel(deviceId, channel);

  if (!deleted) throw new ResponseError(404, 'Tidak Ditemukan', 'Channel tidak ditemukan.');
};
