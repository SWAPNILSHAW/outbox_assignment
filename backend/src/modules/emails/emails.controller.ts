import { Request, Response } from 'express';
import { emailsService } from './emails.service';
import { ListEmailsQuery, ScheduleEmailInput, SearchEmailsQuery } from './emails.validation';

export class EmailsController {
  async schedule(req: Request, res: Response): Promise<void> {
    const input = req.body as ScheduleEmailInput;
    const result = await emailsService.scheduleEmails(req.user!.id, input);
    res.status(201).json(result);
  }

  async list(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as ListEmailsQuery;
    const result = await emailsService.listEmails(req.user!.id, query);
    res.json(result);
  }

  async getById(req: Request, res: Response): Promise<void> {
    const id = req.params.id as string;
    const email = await emailsService.getEmailById(req.user!.id, id);
    res.json({ email });
  }

  async search(req: Request, res: Response): Promise<void> {
    const query = req.query as unknown as SearchEmailsQuery;
    const result = await emailsService.searchEmails(req.user!.id, query);
    res.json(result);
  }
}

export const emailsController = new EmailsController();
