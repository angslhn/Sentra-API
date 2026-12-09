import { Router } from 'express';

import * as TelemetryController from '@/controllers/telemetry.controller.js';
import { deviceAuthorization } from '@/middlewares/device-authorization.js';
import {
  deviceIdFailureLimiter,
  deviceIpFailureLimiter,
  deviceTrafficLimiter,
} from '@/middlewares/device-limiter.js';

const router = Router();

// Autentikasi perangkat lewat header, bukan JWT dashboard. Limiternya
// menghitung percobaan gagal dan volume telemetri per perangkat.
router.post(
  '/',
  deviceIpFailureLimiter,
  deviceIdFailureLimiter,
  deviceTrafficLimiter,
  deviceAuthorization,
  TelemetryController.ingest,
);

export default router;
