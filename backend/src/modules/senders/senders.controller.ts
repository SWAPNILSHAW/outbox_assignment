import { Request, Response } from 'express';
import { sendersService } from './senders.service';
import { CreateSenderInput } from './senders.validation';

export class SendersController {
  async listSenders(req: Request, res: Response): Promise<void> {
    const senders = await sendersService.getSenders(req.user!.id);
    res.json({ senders });
  }

  async createEthereal(req: Request, res: Response): Promise<void> {
    const input = req.body as CreateSenderInput;
    const sender = await sendersService.createEtherealSender(req.user!.id, input.hourlyLimit);
    res.status(201).json({ sender });
  }
}

export const sendersController = new SendersController();
