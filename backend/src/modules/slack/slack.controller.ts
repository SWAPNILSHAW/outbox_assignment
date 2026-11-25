import { Request, Response } from 'express';
import { env } from '../../config/env';
import { slackAuthService } from './slack.service';

export class SlackController {
  connect(req: Request, res: Response): void {
    const url = slackAuthService.getConnectUrl(req.user!.id);
    res.redirect(url);
  }

  async callback(req: Request, res: Response): Promise<void> {
    const code = req.query.code as string | undefined;
    const state = req.query.state as string | undefined;
    const frontendUrl = env.FRONTEND_URL.replace(/\/+$/, '');

    if (!code || !state) {
      res.redirect(`${frontendUrl}/?slack=error&reason=missing_code`);
      return;
    }

    try {
      await slackAuthService.handleCallback(code, state);
      res.redirect(`${frontendUrl}/?slack=connected`);
    } catch {
      res.redirect(`${frontendUrl}/?slack=error`);
    }
  }

  async getStatus(req: Request, res: Response): Promise<void> {
    const status = await slackAuthService.getStatus(req.user!.id);
    res.json(status);
  }

  async disconnect(req: Request, res: Response): Promise<void> {
    await slackAuthService.disconnect(req.user!.id);
    res.json({ success: true, message: 'Slack disconnected successfully' });
  }
}

export const slackController = new SlackController();
