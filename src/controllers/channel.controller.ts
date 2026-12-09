import { requireUser } from '@/helpers/auth-user.js';
import { buildSuccess } from '@/helpers/response.js';

import * as ChannelService from '@/services/channel.service.js';
import * as ChannelValidator from '@/validators/channel.validator.js';
import * as DeviceValidator from '@/validators/device.validator.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Mengambil daftar channel milik perangkat.
 *
 * @param req - request; `params.id` adalah ID perangkat.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const channels = await ChannelService.listChannels(deviceId, user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Daftar channel berhasil diambil.', channels));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil satu channel milik perangkat.
 *
 * @param req - request; `params.id` dan `params.channel`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const channel = ChannelValidator.validateChannelParam(req.params['channel']);
    const data = await ChannelService.getChannel(deviceId, user.id, channel);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Channel berhasil diambil.', data));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Menambah channel baru pada perangkat.
 *
 * @param req - request; `params.id` adalah ID perangkat, body berisi metadata
 *   channel.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const input = ChannelValidator.validateCreate(req.body);
    const channel = await ChannelService.createChannel(deviceId, user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res.status(201).json(buildSuccess('Berhasil', 'Channel berhasil dibuat.', channel));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengubah channel. Validasi dilakukan service karena perlu membandingkan
 * dengan konfigurasi lama (jenis channel tidak boleh berubah tanpa konsistensi).
 *
 * @param req - request; `params.id` dan `params.channel`, body berisi field yang
 *   diubah.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const channel = ChannelValidator.validateChannelParam(req.params['channel']);
    const updated = await ChannelService.updateChannel(deviceId, user.id, channel, req.body);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Channel berhasil diubah.', updated));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Menghapus channel milik perangkat.
 *
 * @param req - request; `params.id` dan `params.channel`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const channel = ChannelValidator.validateChannelParam(req.params['channel']);
    await ChannelService.deleteChannel(deviceId, user.id, channel);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Channel berhasil dihapus.'));
  } catch (err: unknown) {
    next(err);
  }
};
