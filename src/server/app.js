// TODO tests
// TODO should be validating request, but let's see what the plan is
//  Are we doing just mappingRequests here? DataHarmonizer can generate that?
//  But then DataHarmonizer would also be responsible for de-duplication,
//  normalization, etc. Or we could do it here?
import Fastify from 'fastify';
import OpenAI from 'openai';
import cors from '@fastify/cors';
import DataHarmonizerSlotResolver from '../resolvers/DataHarmonizerSlotResolver.js';

/**
 * TODO
 * @param {OpenAI} client TODO
 * @returns {Promise<import('fastify').FastifyInstance>} TODO
 */
const createApp = async (client) => {
  const app = Fastify({ logger: true });
  await app.register(cors, {
    origin: 'http://localhost:8080',
  });
  app.post('/llmMap', async (request) => {
    const { dhSchema, slotName, inputVals } = request.body;
    const resolver = new DataHarmonizerSlotResolver(
      dhSchema,
      slotName,
      inputVals,
      client
    );
    return resolver.llmMap();
  });
  return app;
};

export default createApp;
