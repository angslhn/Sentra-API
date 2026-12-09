import { ResponseError } from '@/helpers/response-error.js';
import { isPlainObject } from '@/utils/object.js';

import * as ChannelInput from '@/validators/inputs/device-channel.input.js';
import * as SharedInput from '@/validators/inputs/shared.input.js';

import type { TelemetryEnvelope } from '@/@types/globals.js';

/** Batas jumlah channel per paket telemetri. */
const MAX_CHANNELS = 200;

/** Batas jumlah ack per paket telemetri. */
const MAX_ACKS = 200;

/** Batas ukuran jendela yang diterima (maksimum 1 jam). */
const MAX_WINDOW_MS = 3_600_000;

/** Pola ID command. */
const COMMAND_ID_PATTERN = /^cmd_[a-z0-9]{3,64}$/;

/** Pola ID perangkat, sama dengan constraint `devices_id_format`. */
const DEVICE_ID_PATTERN = /^[A-Za-z0-9_-]{3,64}$/;

/**
 * Memvalidasi amplop payload telemetri. Nilai channel sendiri belum dicocokkan
 * dengan metadata channel; itu tugas service karena butuh database.
 *
 * @param body - `req.body` mentah.
 * @returns amplop telemetri bersih.
 */
export const validateEnvelope = (body: unknown): TelemetryEnvelope => {
  if (!isPlainObject(body)) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Body telemetri harus berupa objek.');
  }

  const deviceId = body['device_id'];
  const seq = body['seq'];
  const windowMs = body['window_ms'];
  const channels = body['channels'];
  const acks = body['acks'];

  if (typeof deviceId !== 'string' || !DEVICE_ID_PATTERN.test(deviceId)) {
    throw new ResponseError(400, 'Input Tidak Valid', 'device_id tidak valid.');
  }

  if (typeof seq !== 'number' || !Number.isSafeInteger(seq) || seq < 0) {
    throw new ResponseError(400, 'Input Tidak Valid', 'seq harus bilangan bulat tidak negatif.');
  }

  if (
    typeof windowMs !== 'number' ||
    !Number.isSafeInteger(windowMs) ||
    windowMs <= 0 ||
    windowMs > MAX_WINDOW_MS
  ) {
    throw new ResponseError(400, 'Input Tidak Valid', 'window_ms tidak valid.');
  }

  if (!isPlainObject(channels)) {
    throw new ResponseError(400, 'Input Tidak Valid', 'channels harus berupa objek.');
  }

  const channelNames = Object.keys(channels);

  if (channelNames.length > MAX_CHANNELS) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Jumlah channel melebihi batas.');
  }

  let ackList: string[] = [];

  if (acks !== undefined) {
    if (!Array.isArray(acks) || acks.length > MAX_ACKS) {
      throw new ResponseError(400, 'Input Tidak Valid', 'acks harus berupa array.');
    }

    ackList = acks.map((item: unknown): string => {
      if (typeof item !== 'string' || !COMMAND_ID_PATTERN.test(item)) {
        throw new ResponseError(
          400,
          'Input Tidak Valid',
          'Format ID command pada acks tidak valid.',
        );
      }

      return item;
    });
  }

  return {
    device_id: deviceId,
    seq,
    window_ms: windowMs,
    channels,
    acks: ackList,
  };
};

/**
 * Memvalidasi parameter query riwayat telemetri.
 *
 * @param query - `req.query` mentah.
 * @returns filter riwayat yang aman dan sudah dinormalisasi.
 */
export const validateHistoryQuery = (
  query: Record<string, unknown>,
): {
  channel?: string;
  from?: string;
  to?: string;
  limit: number;
} => {
  const channel = query['channel'];
  const from = query['from'];
  const to = query['to'];
  const rawLimit = query['limit'];

  let channelValue: string | undefined;

  if (channel !== undefined) {
    const error = ChannelInput.validateChannel(channel);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    channelValue = String(channel);
  }

  let fromValue: string | undefined;

  if (from !== undefined) {
    const error = SharedInput.validateIsoDateTime(from);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    fromValue = new Date(String(from)).toISOString();
  }

  let toValue: string | undefined;

  if (to !== undefined) {
    const error = SharedInput.validateIsoDateTime(to);

    if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

    toValue = new Date(String(to)).toISOString();
  }

  if (fromValue !== undefined && toValue !== undefined && fromValue > toValue) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Waktu awal harus sebelum waktu akhir.');
  }

  let limit = 200;

  if (rawLimit !== undefined) {
    if (typeof rawLimit !== 'string' || !/^[0-9]{1,4}$/.test(rawLimit)) {
      throw new ResponseError(400, 'Input Tidak Valid', 'Parameter limit tidak valid.');
    }

    limit = Math.min(Number(rawLimit), 1000);
  }

  return {
    ...(channelValue === undefined ? {} : { channel: channelValue }),
    ...(fromValue === undefined ? {} : { from: fromValue }),
    ...(toValue === undefined ? {} : { to: toValue }),
    limit,
  };
};
