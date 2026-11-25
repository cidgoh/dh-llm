import { OpenAI } from 'openai';
import toMatchRBOSnapshot from './helpers/snapshot_helpers/rboSnapshot.js';
import registerMappingEvaluationTests from './helpers/test-registration/registerMappingEvaluationTests.js';
import registerDataHarmonizerSlotTests from './helpers/test-registration/registerDataHarmonizerSlotTests.js';

expect.extend({ toMatchRBOSnapshot });

// Use OPENAI_API_KEY env var TODO allow users to specify env?
const client = new OpenAI({ timeout: 60000 });
const clientModels = {
  chat: 'gpt-6-luna',
  embedding: 'text-embedding-3-small',
};
const generateGolden = process.env.GENERATE_GOLDEN === 'true';

describe('MappingEvaluationResolver', () => {
  registerMappingEvaluationTests(client, clientModels, generateGolden);
});

describe('DataHarmonizerSlotResolver', () => {
  registerDataHarmonizerSlotTests(client, clientModels, generateGolden);
});
