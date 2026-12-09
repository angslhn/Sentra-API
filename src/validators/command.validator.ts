import { ResponseError } from '@/helpers/response-error.js';
import { isPlainObject } from '@/utils/object.js';

import * as ChannelInput from '@/validators/inputs/device-channel.input.js';

import type { CommandStatus, CommandType, CreateCommandInput } from '@/@types/globals.js';

/** Jenis command yang diizinkan (allowlist aplikasi). */
const COMMAND_TYPES: readonly CommandType[] = [
  'relay.set',
  'door.set',
  'button.press',
  'alarm.reset',
  'schedule.set',
];

/** Status command yang boleh dipakai sebagai filter daftar. */
const COMMAND_STATUSES: readonly CommandStatus[] = ['pending', 'sent', 'done', 'failed', 'expired'];

/** Pola ID command, sesuai `commands_id_format`. */
const COMMAND_ID_PATTERN = /^cmd_[a-z0-9]{3,64}$/;

/**
 * Mengambil body mentah sebagai record tanpa mempercayai tipenya.
 *
 * @param body - `req.body` mentah.
 * @returns objek body, atau objek kosong bila bukan objek.
 */
const asRecord = (body: unknown): Record<string, unknown> => (isPlainObject(body) ? body : {});

/**
 * Memeriksa nama channel pada params command.
 *
 * @param value - nilai mentah.
 * @returns nama channel valid.
 */
const requireChannel = (value: unknown): string => {
  const error = ChannelInput.validateChannel(value);

  if (error) throw new ResponseError(400, 'Input Tidak Valid', error);

  return String(value);
};

/**
 * Memeriksa nilai boolean eksplisit. Command tidak mendukung `toggle`.
 *
 * @param value - nilai mentah.
 * @param label - nama field untuk pesan galat.
 * @returns nilai boolean.
 */
const requireBoolean = (value: unknown, label: string): boolean => {
  if (typeof value !== 'boolean') {
    throw new ResponseError(400, 'Input Tidak Valid', `${label} harus bernilai true atau false.`);
  }

  return value;
};

/**
 * Memeriksa teks waktu pada params `schedule.set`.
 *
 * @param value - nilai mentah.
 * @param label - nama field.
 * @returns teks yang sudah di-trim.
 */
const requireScheduleTime = (value: unknown, label: string): string => {
  if (typeof value !== 'string' || value.trim().length === 0 || value.trim().length > 64) {
    throw new ResponseError(400, 'Input Tidak Valid', `${label} tidak valid.`);
  }

  return value.trim();
};

/**
 * Memvalidasi body pembuatan command dan menormalkan params sesuai tipe.
 *
 * @param body - `req.body` mentah.
 * @returns command bersih.
 */
export const validateCreate = (body: unknown): CreateCommandInput => {
  const source = asRecord(body);
  const type = source['type'];
  const rawParams = source['params'];

  if (typeof type !== 'string' || !COMMAND_TYPES.includes(type as CommandType)) {
    throw new ResponseError(400, 'Input Tidak Valid', 'Tipe command tidak didukung.');
  }

  if (rawParams !== undefined && !isPlainObject(rawParams)) {
    throw new ResponseError(400, 'Input Tidak Valid', 'params harus berupa objek.');
  }

  const params = isPlainObject(rawParams) ? rawParams : {};

  switch (type as CommandType) {
    case 'relay.set':
      return {
        type: 'relay.set',
        params: {
          channel: requireChannel(params['channel']),
          value: requireBoolean(params['value'], 'value'),
        },
      };

    case 'door.set': {
      const normalized: Record<string, unknown> = {
        value: requireBoolean(params['value'], 'value'),
      };

      if (params['channel'] !== undefined) {
        normalized['channel'] = requireChannel(params['channel']);
      }

      return { type: 'door.set', params: normalized };
    }

    case 'button.press':
      return {
        type: 'button.press',
        params: { channel: requireChannel(params['channel']) },
      };

    case 'alarm.reset':
      return { type: 'alarm.reset', params: {} };

    case 'schedule.set':
      return {
        type: 'schedule.set',
        params: {
          channel: requireChannel(params['channel']),
          on_at: requireScheduleTime(params['on_at'], 'on_at'),
          off_at: requireScheduleTime(params['off_at'], 'off_at'),
        },
      };
  }
};

/**
 * Memvalidasi parameter daftar command.
 *
 * @param query - `req.query` mentah.
 * @returns filter status, batas, dan offset.
 */
export const validateListQuery = (
  query: Record<string, unknown>,
): { status?: CommandStatus; limit: number; offset: number } => {
  const rawStatus = query['status'];
  const rawLimit = query['limit'];
  const rawPage = query['page'];

  let status: CommandStatus | undefined;

  if (rawStatus !== undefined) {
    if (typeof rawStatus !== 'string' || !COMMAND_STATUSES.includes(rawStatus as CommandStatus)) {
      throw new ResponseError(400, 'Input Tidak Valid', 'Status command tidak valid.');
    }

    status = rawStatus as CommandStatus;
  }

  const toInt = (value: unknown, fallback: number): number => {
    if (value === undefined) return fallback;

    if (typeof value !== 'string' || !/^[0-9]{1,4}$/.test(value)) {
      throw new ResponseError(400, 'Input Tidak Valid', 'Parameter angka tidak valid.');
    }

    return Number(value);
  };

  const limit = Math.min(toInt(rawLimit, 50), 100);
  const page = Math.max(toInt(rawPage, 1), 1);

  return {
    ...(status === undefined ? {} : { status }),
    limit,
    offset: (page - 1) * limit,
  };
};

/**
 * Memvalidasi parameter ID command.
 *
 * @param value - nilai mentah dari `req.params`.
 * @returns ID command valid.
 */
export const validateCommandId = (value: unknown): string => {
  if (typeof value !== 'string' || !COMMAND_ID_PATTERN.test(value)) {
    throw new ResponseError(400, 'Input Tidak Valid', 'ID command tidak valid.');
  }

  return value;
};
