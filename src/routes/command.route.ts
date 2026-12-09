import { Router } from 'express';

import * as CommandController from '@/controllers/command.controller.js';
import { authorization } from '@/middlewares/authorization.js';

// mergeParams membuat `:id` dari parent route tersedia di sini.
const router = Router({ mergeParams: true });

router.use(authorization);

router.get('/', CommandController.list);
router.post('/', CommandController.create);
router.get('/:commandId', CommandController.getById);

export default router;
