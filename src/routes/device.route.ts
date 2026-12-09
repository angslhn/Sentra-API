import { Router } from 'express';

import * as DeviceController from '@/controllers/device.controller.js';
import * as TelemetryController from '@/controllers/telemetry.controller.js';
import { authorization } from '@/middlewares/authorization.js';

const router = Router();

// Semua endpoint perangkat dan riwayatnya membutuhkan identitas pengguna.
router.use(authorization);

router.get('/', DeviceController.list);
router.post('/', DeviceController.create);

// Riwayat/state adalah data dashboard, bukan endpoint perangkat.
router.get('/:id/telemetry', TelemetryController.history);
router.get('/:id/states', TelemetryController.states);

router.get('/:id', DeviceController.getById);
router.patch('/:id', DeviceController.update);
router.delete('/:id', DeviceController.remove);
router.post('/:id/rotate-secret', DeviceController.rotateSecret);

export default router;
