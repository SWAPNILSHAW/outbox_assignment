import { Router } from 'express';
import { requireAuth } from '../../middlewares/requireAuth';
import { authController } from './auth.controller';

const router = Router();

router.get('/google', (req, res) => authController.googleLogin(req, res));
router.get('/google/callback', (req, res, next) =>
  Promise.resolve(authController.googleCallback(req, res)).catch(next)
);
router.post('/login', (req, res, next) =>
  Promise.resolve(authController.emailLogin(req, res)).catch(next)
);
router.get('/me', requireAuth, (req, res) => authController.getMe(req, res));
router.post('/logout', (req, res) => authController.logout(req, res));

export const authRoutes = router;
