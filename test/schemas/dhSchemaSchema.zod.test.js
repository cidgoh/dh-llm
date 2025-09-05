import fc from 'fast-check';
import DHSchemaSchema from '../../src/schemas/dhSchemaSchema.zod';

const dangerousKeys = new Set(Object.getOwnPropertyNames(Object.prototype));

const arbDHSchemaSchemaFixture = fc
  .dictionary(
    fc.string().filter((k) => !dangerousKeys.has(k)),
    fc.record({
      permissible_values: fc.array(fc.string()),
    }),
    { minKeys: 1 }
  )
  .chain((enums) =>
    fc.record({
      slots: fc.dictionary(
        fc.string(),
        fc.record({
          any_of: fc.array(
            fc.record({
              range: fc.constantFrom(...Object.keys(enums)),
            })
          ),
        })
      ),
      enums: fc.constant(enums),
    })
  );

export default arbDHSchemaSchemaFixture;

test('Valid DHSchemaSchema shape', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      expect(() => DHSchemaSchema.parse(fixture)).not.toThrow();
    }),
    { verbose: 1 }
  );
});

test('slots.any_of.range does not exists in enums', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      // eslint-disable-next-line no-param-reassign
      fixture.slots = {
        foo: { any_of: [{ range: 'ham' }, { range: 'spam' }] },
      };
      // eslint-disable-next-line no-param-reassign
      fixture.enums = { bar: { permissible_values: ['eggs'] } };

      expect(() => DHSchemaSchema.parse(fixture)).toThrow();
    }),
    { verbose: 1 }
  );
});
