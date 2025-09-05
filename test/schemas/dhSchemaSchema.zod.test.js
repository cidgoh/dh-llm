import fc from 'fast-check';
import DHSchemaSchema from '../../src/schemas/dhSchemaSchema.zod';

const arbDHSchemaSchemaFixture = fc.record({
  slots: fc.dictionary(
    fc.string(),
    fc.record({
      any_of: fc.array(
        fc.record({
          range: fc.string(),
        })
      ),
    })
  ),
  enums: fc.dictionary(
    fc.string(),
    fc.record({
      permissible_values: fc.dictionary(fc.string(), fc.anything()),
    })
  ),
});

export default arbDHSchemaSchemaFixture;

test('Valid DHSchemaSchema shape', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      expect(() => DHSchemaSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});
