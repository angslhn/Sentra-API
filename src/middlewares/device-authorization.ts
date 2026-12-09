import * as DeviceCredential from '@/helpers/device-credential.js';
import { ResponseError } from '@/helpers/response-error.js';

import * as DeviceQuery from '@/queries/device.js';

import type { NextFunction, Request, Response } from 'express';

/**
 * Mengambil header perangkat setelah di-trim. Header yang kosong dianggap tidak
 * ada; secret tidak pernah dicatat ke log.
 *
 * @param req - request.
 * @param name - nama header.
 * @returns nilai header, atau `undefined`.
 */
const readHeader = (req: Request, name: string): string | undefined => {
  const value = req.header(name)?.trim();

  return value && value.length > 0 ? value : undefined;
};

/**
 * Middleware autentikasi perangkat. Memverifikasi `DEVICE_ID` terdaftar/aktif,
 * `ID_DASHBOARD` milik akun yang sama, dan hash secret cocok. Pesan gagal
 * dibuat generik supaya tidak membocorkan bagian mana yang salah.
 *
 * @param req - request.
 * @param _res - response (tidak dipakai).
 * @param next - lanjut ke handler atau meneruskan error.
 * @returns tidak ada.
 */
export const deviceAuthorization = async (
  req: Request,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const deviceId = readHeader(req, 'x-device-id');
    const dashboardId = readHeader(req, 'x-dashboard-id');
    const secret = readHeader(req, 'x-device-secret');

    if (!deviceId || !dashboardId || !secret) {
      throw new ResponseError(401, 'Tidak Terautentikasi', 'Autentikasi perangkat gagal.');
    }

    const device = await DeviceQuery.findForAuth(deviceId);
    const providedHash = DeviceCredential.hashDeviceSecret(secret);

    if (
      !device ||
      !device.is_active ||
      device.id_dashboard !== dashboardId ||
      !DeviceCredential.secretsMatch(providedHash, device.dashboard_secret_hash)
    ) {
      throw new ResponseError(401, 'Tidak Terautentikasi', 'Autentikasi perangkat gagal.');
    }

    req.device = {
      device_id: device.device_id,
      user_id: device.user_id,
      id_dashboard: device.id_dashboard,
    };

    next();
  } catch (err: unknown) {
    next(err);
  }
};
