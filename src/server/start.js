// TODO tests
import createApp from './app.js';

const app = await createApp();

await app.listen({
  port: 3000,
  host: '127.0.0.1',
});
