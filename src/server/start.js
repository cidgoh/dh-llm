// TODO tests
import createApp from './app.js';
import createOpenAIClient from '../lib/openaiClient.js';

const client = createOpenAIClient();

const app = await createApp(client);

await app.listen({
  port: 3000,
  host: '127.0.0.1',
});
