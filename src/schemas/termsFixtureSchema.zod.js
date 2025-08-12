import { z } from 'zod';

// TODO incorporate pre-processing here
const TermsFixtureSchema = z.strictObject({
  // TODO slot
  // TODO enums-len (can you validate less than canonical?)
  // TODO terms
});

export default TermsFixtureSchema;
