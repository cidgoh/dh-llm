import fc from 'fast-check';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures';
import DHSchemaSchema from '../../src/schemas/dhSchemaSchema.zod';

test('Valid DHSchemaSchema shape', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      expect(() => DHSchemaSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
