import { Router } from 'express';
import { requireAuth } from '../../middlewares/requireAuth';
import { validate } from '../../middlewares/validate';
import { sendersController } from './senders.controller';
import { createSenderSchema } from './senders.validation';

const router = Router();

router.get('/', requireAuth, (req, res, next) =>
  sendersController.listSenders(req, res).catch(next)
);

router.post(
  '/ethereal',
  requireAuth,
  validate({ body: createSenderSchema }),
  (req, res, next) => sendersController.createEthereal(req, res).catch(next)
);

export const sendersRoutes = router;
