// TODO tests
import Fastify from 'fastify';

/**
 * TODO
 * @returns {import('fastify').FastifyInstance} TODO
 */
const createApp = () => {
  const app = Fastify({ logger: true });
  app.get('/health', async () => 'ok');
  return app;
};

export default createApp;
