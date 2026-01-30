import fc from 'fast-check';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures';
import parseSlotDescriptions from '../../src/parsers/slotDescriptionsParser';

test('Single slot', () => {
  const fixture = {
    slots: {
      mySlot: { description: 'Description for mySlot' },
    },
    enums: {},
  };
  const expected = {
    mySlot: 'Description for mySlot',
  };
  expect(parseSlotDescriptions(fixture)).toEqual(expected);
});

test('Multiple slots', () => {
  const fixture = {
    slots: {
      slot1: { description: 'Description 1' },
      slot2: { description: 'Description 2' },
    },
    enums: {},
  };
  const expected = {
    slot1: 'Description 1',
    slot2: 'Description 2',
  };
  expect(parseSlotDescriptions(fixture)).toEqual(expected);
});

test('Slots with extra fields', () => {
  const fixture = {
    slots: {
      slotX: { description: 'Desc X', any_of: [{ range: 'EnumX' }] },
      slotY: { description: 'Desc Y', any_of: [{ range: 'EnumY' }] },
    },
    enums: {
      EnumX: { permissible_values: { A: {}, B: {} } },
      EnumY: { permissible_values: { C: {} } },
    },
  };
  const expected = {
    slotX: 'Desc X',
    slotY: 'Desc Y',
  };
  expect(parseSlotDescriptions(fixture)).toEqual(expected);
});

test('Valid slotDescriptions pseudo-oracle', () => {
  fc.assert(
    fc.property(arbDHSchemaSchemaFixture, (fixture) => {
      // const slotDescriptions = {}; // Previous code, Does not fail test.
      const slotDescriptions = Object.create(null); // fix prototype pollution.
      // caused same failure as for permissibleVals change.
      // Fixed this via changes to slotDescriptionsParser.js function.
      const slotsKeys = Object.keys(fixture.slots);

      for (let i = 0; i < slotsKeys.length; i += 1) {
        const slotName = slotsKeys[i];
        const slot = fixture.slots[slotName];
        slotDescriptions[slotName] = slot.description;
      }

      expect(parseSlotDescriptions(fixture)).toStrictEqual(slotDescriptions);
    })
  );
});
