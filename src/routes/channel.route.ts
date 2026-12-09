import { Router } from 'express';

import * as ChannelController from '@/controllers/channel.controller.js';
import { authorization } from '@/middlewares/authorization.js';

// mergeParams membuat `:id` dari parent route tersedia di sini.
const router = Router({ mergeParams: true });

router.use(authorization);

router.get('/', ChannelController.list);
router.post('/', ChannelController.create);
router.get('/:channel', ChannelController.getById);
router.patch('/:channel', ChannelController.update);
router.delete('/:channel', ChannelController.remove);

export default router;
