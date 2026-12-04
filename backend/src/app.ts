import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { env } from './config/env';
import { adminRouter } from './routes/admin.routes';
import { authRouter } from './routes/auth.routes';
import { callsRouter } from './routes/calls.routes';
import { celebritiesRouter } from './routes/celebrities.routes';
import { eventsRouter } from './routes/events.routes';
import { subscriptionsRouter } from './routes/subscriptions.routes';
import { supportRouter } from './routes/support.routes';

export function createApp() {
  const app = express();

  app.use(helmet());
  app.use(
    cors({
      origin: env.webOrigin,
      credentials: true,
    }),
  );
  app.use(express.json({ limit: '5mb' }));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'new-friends-backend' });
  });

  app.use('/api/v1/auth', authRouter);
  app.use('/api/v1/events', eventsRouter);
  app.use('/api/v1/celebrities', celebritiesRouter);
  app.use('/api/v1/subscriptions', subscriptionsRouter);
  app.use('/api/v1/support', supportRouter);
  app.use('/api/v1/admin', adminRouter);
  app.use('/api/v1/calls', callsRouter);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error(err);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
