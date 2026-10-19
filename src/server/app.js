// TODO tests
import Fastify from 'fastify';
import cors from '@fastify/cors';

/**
 * TODO
 * @returns {Promise<import('fastify').FastifyInstance>} TODO
 */
const createApp = async () => {
  const app = Fastify({ logger: true });
  await app.register(cors, {
    origin: 'http://localhost:8080',
  });
  app.get('/health', async () => 'ok');
  return app;
};

export default createApp;
