import http from 'http';
import { createApp } from './app';
import { env } from './config/env';
import { attachSocketServer } from './realtime/socket';

const app = createApp();
const server = http.createServer(app);
const io = attachSocketServer(server);

app.set('io', io);

server.listen(env.port, () => {
  console.log(`New Friends backend listening on http://localhost:${env.port}`);
});
