import { Router } from 'express';

import * as ZoneController from '@/controllers/zone.controller.js';
import { authorization } from '@/middlewares/authorization.js';

const router = Router();

// Semua endpoint zona membutuhkan identitas pengguna.
router.use(authorization);

router.get('/', ZoneController.list);
router.post('/', ZoneController.create);
router.get('/:id', ZoneController.getById);
router.patch('/:id', ZoneController.update);
router.delete('/:id', ZoneController.remove);

export default router;
