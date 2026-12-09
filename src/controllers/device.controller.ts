import { requireUser } from '@/helpers/auth-user.js';
import { buildSuccess } from '@/helpers/response.js';

import * as DeviceService from '@/services/device.service.js';
import * as DeviceValidator from '@/validators/device.validator.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Mengambil daftar perangkat milik pengguna.
 *
 * @param req - request; query berisi `limit`/`page`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const options = DeviceValidator.validateListQuery(req.query as Record<string, unknown>);
    const devices = await DeviceService.listDevices(user.id, options);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Daftar perangkat berhasil diambil.', devices));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil satu perangkat milik pengguna.
 *
 * @param req - request; `params.id` adalah ID perangkat.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const device = await DeviceService.getDevice(deviceId, user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Perangkat berhasil diambil.', device));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Menambah perangkat baru. Response memuat kredensial firmware; secret hanya
 * ditampilkan sekali pada response ini.
 *
 * @param req - request; body berisi `name` dan `zone_id` opsional.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const input = DeviceValidator.validateCreate(req.body);
    const result = await DeviceService.createDevice(user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res
      .status(201)
      .json(
        buildSuccess(
          'Berhasil',
          'Perangkat berhasil dibuat. Simpan kredensial ini; secret tidak akan ditampilkan lagi.',
          result,
        ),
      );
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengubah perangkat milik pengguna.
 *
 * @param req - request; `params.id` adalah ID perangkat, body berisi field yang
 *   diubah.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const input = DeviceValidator.validateUpdate(req.body);
    const device = await DeviceService.updateDevice(deviceId, user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Perangkat berhasil diubah.', device));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Menghapus perangkat milik pengguna beserta data turunannya.
 *
 * @param req - request; `params.id` adalah ID perangkat.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    await DeviceService.deleteDevice(deviceId, user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Perangkat berhasil dihapus.'));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Merotasi secret perangkat. Secret baru hanya ditampilkan sekali; perangkat
 * harus di-flash ulang dengan nilai baru.
 *
 * @param req - request; `params.id` adalah ID perangkat.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const rotateSecret = async (
  req: Request,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const credentials = await DeviceService.rotateDeviceSecret(deviceId, user.id);

    res.set('Cache-Control', 'private, no-store');
    res
      .status(200)
      .json(
        buildSuccess(
          'Berhasil',
          'Secret perangkat berhasil dirotasi. Simpan secret baru; nilai lama tidak berlaku lagi.',
          credentials,
        ),
      );
  } catch (err: unknown) {
    next(err);
  }
};
