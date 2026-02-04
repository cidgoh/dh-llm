import fc from 'fast-check';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures';
import parsePermissibleVals from '../../src/parsers/permissibleValsParser';

test('single slot, single enum', () => {
  const fixture = {
    slots: {
      mySlot: { any_of: [{ range: 'MyEnum' }] },
    },
    enums: {
      MyEnum: {
        permissible_values: {
          A: {},
          B: {},
        },
      },
    },
  };

  const expected = {
    mySlot: ['A', 'B'],
  };

  expect(parsePermissibleVals(fixture)).toEqual(expected);
});

test('slot with multiple enums', () => {
  const fixture = {
    slots: {
      mySlot: { any_of: [{ range: 'Enum1' }, { range: 'Enum2' }] },
    },
    enums: {
      Enum1: { permissible_values: { A: {}, B: {} } },
      Enum2: { permissible_values: { C: {}, D: {} } },
    },
  };

  const expected = {
    mySlot: ['A', 'B', 'C', 'D'],
  };

  expect(parsePermissibleVals(fixture)).toEqual(expected);
});

test('slot with no any_of', () => {
  const fixture = {
    slots: {
      emptySlot: {},
    },
    enums: {},
  };

  const expected = {};

  expect(parsePermissibleVals(fixture)).toEqual(expected);
});

test('enum with empty permissible_values', () => {
  const fixture = {
    slots: {
      slotA: { any_of: [{ range: 'EmptyEnum' }] },
    },
    enums: {
      EmptyEnum: { permissible_values: {} },
    },
  };

  const expected = {};

  expect(parsePermissibleVals(fixture)).toEqual(expected);
});

test('multiple slots sharing enums', () => {
  const fixture = {
    slots: {
      slot1: { any_of: [{ range: 'SharedEnum' }] },
      slot2: { any_of: [{ range: 'SharedEnum' }] },
    },
    enums: {
      SharedEnum: { permissible_values: { X: {}, Y: {} } },
    },
  };

  const expected = {
    slot1: ['X', 'Y'],
    slot2: ['X', 'Y'],
  };

  expect(parsePermissibleVals(fixture)).toEqual(expected);
});

test('Valid permissibleVals pseudo-oracle', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      const permissibleVals = Object.create(null); // Supposed fix
      const slotsKeys = Object.keys(fixture.slots);

      for (let i = 0; i < slotsKeys.length; i += 1) {
        let atLeastOnePermissibleVal = false;
        const slotName = slotsKeys[i];
        const slot = fixture.slots[slotName];

        if (Object.hasOwn(slot, 'any_of')) {
          for (let j = 0; j < slot.any_of.length; j += 1) {
            const { range } = slot.any_of[j];

            if (Object.hasOwn(fixture.enums, range)) {
              // Supposed fix for line 96 failing test
              const rangeVals = Object.keys(
                fixture.enums[range].permissible_values
              );

              if (rangeVals.length > 0) {
                if (!atLeastOnePermissibleVal) {
                  permissibleVals[slotName] = rangeVals;
                  atLeastOnePermissibleVal = true;
                } else {
                  permissibleVals[slotName] =
                    permissibleVals[slotName].concat(rangeVals);
                }
              }
            }
          }
        }
      }

      expect(parsePermissibleVals(fixture)).toStrictEqual(permissibleVals);
    })
  );
});
