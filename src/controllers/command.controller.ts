import { requireUser } from '@/helpers/auth-user.js';
import { buildSuccess } from '@/helpers/response.js';

import * as CommandService from '@/services/command.service.js';
import * as CommandValidator from '@/validators/command.validator.js';
import * as DeviceValidator from '@/validators/device.validator.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Membuat command baru untuk perangkat.
 *
 * @param req - request; `params.id` adalah ID perangkat, body berisi `type` dan
 *   `params`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const input = CommandValidator.validateCreate(req.body);
    const command = await CommandService.createCommand(deviceId, user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res.status(201).json(buildSuccess('Berhasil', 'Command berhasil dibuat.', command));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil daftar command perangkat.
 *
 * @param req - request; `params.id`, query `status`/`limit`/`page`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const options = CommandValidator.validateListQuery(req.query as Record<string, unknown>);
    const commands = await CommandService.listCommands(deviceId, user.id, options);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Daftar command berhasil diambil.', commands));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil satu command perangkat.
 *
 * @param req - request; `params.id` adalah ID perangkat, `params.commandId`
 *   adalah ID command.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const commandId = CommandValidator.validateCommandId(req.params['commandId']);
    const command = await CommandService.getCommand(deviceId, user.id, commandId);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Command berhasil diambil.', command));
  } catch (err: unknown) {
    next(err);
  }
};
