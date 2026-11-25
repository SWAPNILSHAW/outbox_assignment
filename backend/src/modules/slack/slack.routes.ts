import { Router } from 'express';
import { requireAuth } from '../../middlewares/requireAuth';
import { slackController } from './slack.controller';

const router = Router();

router.get('/connect', requireAuth, (req, res) => slackController.connect(req, res));
router.get('/callback', (req, res, next) =>
  Promise.resolve(slackController.callback(req, res)).catch(next)
);
router.get('/status', requireAuth, (req, res, next) =>
  Promise.resolve(slackController.getStatus(req, res)).catch(next)
);
router.delete('/disconnect', requireAuth, (req, res, next) =>
  Promise.resolve(slackController.disconnect(req, res)).catch(next)
);

export const slackRoutes = router;
