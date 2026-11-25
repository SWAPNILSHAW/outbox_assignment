import { Router } from 'express';
import { requireAuth } from '../../middlewares/requireAuth';
import { validate } from '../../middlewares/validate';
import { emailsController } from './emails.controller';
import {
  listEmailsQuerySchema,
  scheduleEmailSchema,
  searchEmailsQuerySchema,
} from './emails.validation';

const router = Router();

router.post(
  '/schedule',
  requireAuth,
  validate({ body: scheduleEmailSchema }),
  (req, res, next) => emailsController.schedule(req, res).catch(next)
);

router.get(
  '/search',
  requireAuth,
  validate({ query: searchEmailsQuerySchema }),
  (req, res, next) => emailsController.search(req, res).catch(next)
);

router.get(
  '/',
  requireAuth,
  validate({ query: listEmailsQuerySchema }),
  (req, res, next) => emailsController.list(req, res).catch(next)
);

router.get(
  '/:id',
  requireAuth,
  (req, res, next) => emailsController.getById(req, res).catch(next)
);

export const emailRoutes = router;
