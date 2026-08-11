import fc from 'fast-check';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures.js';
import DHSchemaSchema from '../../src/schemas/dhSchemaSchema.zod.js';

test('Valid DHSchemaSchema shape', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      expect(() => DHSchemaSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
