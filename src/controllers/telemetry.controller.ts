import { requireDevice } from '@/helpers/auth-device.js';
import { requireUser } from '@/helpers/auth-user.js';
import { buildSuccess } from '@/helpers/response.js';

import * as TelemetryService from '@/services/telemetry.service.js';
import * as DeviceValidator from '@/validators/device.validator.js';
import * as TelemetryValidator from '@/validators/telemetry.validator.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Menerima satu paket telemetri dari perangkat. Response mengikuti kontrak
 * perangkat di PRD 5.4 (bukan bentuk `{title,message,data}`): perangkat butuh
 * `server_time`, `commands`, dan daftar channel bermasalah.
 *
 * @param req - request; header perangkat dan body telemetri.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const ingest = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const device = requireDevice(req);
    const payload = TelemetryValidator.validateEnvelope(req.body);
    const result = await TelemetryService.ingestTelemetry(device, payload);

    res.set('Cache-Control', 'no-store');
    res.status(200).json(result);
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil riwayat telemetri satu perangkat untuk grafik dashboard.
 *
 * @param req - request; `params.id`, query `channel`/`from`/`to`/`limit`.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const history = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const filter = TelemetryValidator.validateHistoryQuery(req.query as Record<string, unknown>);
    const rows = await TelemetryService.getTelemetryHistory(deviceId, user.id, filter);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'Riwayat telemetri berhasil diambil.', rows));
  } catch (err: unknown) {
    next(err);
  }
};

/**
 * Mengambil state terakhir channel stateful milik perangkat.
 *
 * @param req - request; `params.id` adalah ID perangkat.
 * @param res - response.
 * @param next - meneruskan error ke error handler global.
 * @returns tidak ada.
 */
export const states = async (req: Request, res: Response, next: NextFunction): Promise<void> => {
  try {
    const user = requireUser(req);
    const deviceId = DeviceValidator.validateDeviceId(req.params['id']);
    const rows = await TelemetryService.getDeviceStates(deviceId, user.id);

    res.set('Cache-Control', 'private, no-store');
    res.status(200).json(buildSuccess('Berhasil', 'State perangkat berhasil diambil.', rows));
  } catch (err: unknown) {
    next(err);
  }
};
