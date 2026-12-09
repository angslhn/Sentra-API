import { requireUser } from '@/helpers/auth-user.js';
import { buildSuccess } from '@/helpers/response.js';

import * as ZoneService from '@/services/zone.service.js';
import * as ZoneValidator from '@/validators/zone.validator.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Mengambil daftar zona milik pengguna yang sedang masuk.
 *
 * @param req - request; query berisi `limit`/`page`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const list = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const options = ZoneValidator.validateListQuery(req.query as Record<string, unknown>);
    const zones = await ZoneService.listZones(user.id, options);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Daftar zona berhasil diambil.', zones));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil satu zona milik pengguna.
 *
 * @param req - request; `params.id` adalah ID zona.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const getById = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const id = ZoneValidator.validateId(req.params['id']);
    const zone = await ZoneService.getZone(id, user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Zona berhasil diambil.', zone));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Membuat zona baru milik pengguna.
 *
 * @param req - request; body berisi `name` dan `kind`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const create = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const input = ZoneValidator.validateCreate(req.body);
    const zone = await ZoneService.createZone(user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res.status(201).json(buildSuccess('Berhasil', 'Zona berhasil dibuat.', zone));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengubah zona milik pengguna.
 *
 * @param req - request; `params.id` adalah ID zona, body berisi field yang diubah.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const update = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const id = ZoneValidator.validateId(req.params['id']);
    const input = ZoneValidator.validateUpdate(req.body);
    const zone = await ZoneService.updateZone(id, user.id, input);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Zona berhasil diubah.', zone));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Menghapus zona milik pengguna. Perangkat di zona tersebut tidak dihapus.
 *
 * @param req - request; `params.id` adalah ID zona.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const remove = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const id = ZoneValidator.validateId(req.params['id']);
    await ZoneService.deleteZone(id, user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Zona berhasil dihapus.'));
  } catch (err: unknown) {
    next(err);
  }
};
