import { Request, Response } from 'express';
import { env } from '../../config/env';
import { authService } from './auth.service';

export class AuthController {
  googleLogin(req: Request, res: Response): void {
    const host = req.get('host') || 'localhost:4000';
    const redirectUri = `${req.protocol}://${host}/api/auth/google/callback`;
    const url = authService.getGoogleAuthUrl(redirectUri);
    res.redirect(url);
  }

  async googleCallback(req: Request, res: Response): Promise<void> {
    const code = req.query.code as string | undefined;
    const host = req.get('host') || 'localhost:4000';
    const isMobileNetwork = host.includes('192.168.1.4');
    const frontendBase = isMobileNetwork
      ? 'http://192.168.1.4:3000'
      : env.FRONTEND_URL.replace(/\/+$/, '');

    if (!code) {
      res.redirect(`${frontendBase}/?error=missing_code`);
      return;
    }

    const redirectUri = `${req.protocol}://${host}/api/auth/google/callback`;
    const { token } = await authService.handleGoogleCallback(code, redirectUri);
    const isProd = env.NODE_ENV === 'production';

    res.cookie('token', token, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    });

    res.redirect(`${frontendBase}/`);
  }

  async emailLogin(req: Request, res: Response): Promise<void> {
    const email =
      (req.body.email as string)?.trim().toLowerCase() || 'oliver.brown@domain.io';
    const name = req.body.name as string | undefined;

    const { token, user } = await authService.loginWithEmail(email, name);
    const isProd = env.NODE_ENV === 'production';

    res.cookie('token', token, {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
      maxAge: 7 * 24 * 60 * 60 * 1000,
    });

    res.json({ success: true, user });
  }

  getMe(req: Request, res: Response): void {
    res.json({
      user: req.user,
    });
  }

  logout(_req: Request, res: Response): void {
    const isProd = env.NODE_ENV === 'production';
    res.clearCookie('token', {
      httpOnly: true,
      secure: isProd,
      sameSite: isProd ? 'none' : 'lax',
    });
    res.json({ success: true, message: 'Logged out successfully' });
  }
}

export const authController = new AuthController();
