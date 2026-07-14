import fc from 'fast-check';
import { arbDHSchemaSchemaFixture } from '../fixtures/sharedFixtures';
import parsePermissibleVals, {
  anyOfToVals,
  mergePermissibleVals,
  parseClassSlotUsagePermissibleVals,
  parseSlotPermissibleVals,
} from '../../src/parsers/permissibleValsParser';

describe('anyOfToVals', () => {
  const enums = {
    FirstMenu: {
      permissible_values: {
        one: {},
        two: {},
      },
    },
    SecondMenu: {
      permissible_values: {
        three: {},
      },
    },
  };

  test('one referenced enum', () => {
    const anyOf = [{ range: 'FirstMenu' }];
    expect(anyOfToVals(anyOf, enums)).toEqual(['one', 'two']);
  });

  test('multiple referenced enums', () => {
    const anyOf = [{ range: 'FirstMenu' }, { range: 'SecondMenu' }];
    expect(anyOfToVals(anyOf, enums)).toEqual(['one', 'two', 'three']);
  });

  test('anyOf is empty', () => {
    expect(anyOfToVals([], enums)).toEqual([]);
  });

  test('range that does not exist in enums', () => {
    const anyOf = [{ range: 'MissingMenu' }];
    expect(anyOfToVals(anyOf, enums)).toEqual([]);
  });

  test('enum without permissible values', () => {
    const anyOf = [{ range: 'EmptyMenu' }];
    const enumsWithoutPermissibleVals = {
      EmptyMenu: {},
    };
    expect(anyOfToVals(anyOf, enumsWithoutPermissibleVals)).toEqual([]);
  });

  test('enums is undefined', () => {
    const anyOf = [{ range: 'FirstMenu' }];
    expect(anyOfToVals(anyOf, undefined)).toEqual([]);
  });

  test('anyOf is undefined', () => {
    expect(anyOfToVals(undefined, enums)).toEqual([]);
  });
});

describe('mergePermissibleVals', () => {
  test('no objects', () => {
    expect(mergePermissibleVals()).toEqual({});
  });

  test('one permissibleVals object', () => {
    expect(
      mergePermissibleVals({
        slotOne: ['a', 'b'],
      })
    ).toEqual({
      slotOne: ['a', 'b'],
    });
  });

  test('entries with different slot names', () => {
    expect(
      mergePermissibleVals(
        {
          slotOne: ['a'],
        },
        {
          slotTwo: ['b'],
        }
      )
    ).toEqual({
      slotOne: ['a'],
      slotTwo: ['b'],
    });
  });

  test('values belonging to the same slot', () => {
    expect(
      mergePermissibleVals(
        {
          slotOne: ['a', 'b'],
        },
        {
          slotOne: ['c'],
        }
      )
    ).toEqual({
      slotOne: ['a', 'b', 'c'],
    });
  });

  test('duplicate values', () => {
    expect(
      mergePermissibleVals(
        {
          slotOne: ['a', 'b'],
        },
        {
          slotOne: ['b', 'c', 'a'],
        }
      )
    ).toEqual({
      slotOne: ['a', 'b', 'c'],
    });
  });

  test('no modifications to input objects or arrays', () => {
    const first = {
      slotOne: ['a', 'b'],
    };
    const second = {
      slotOne: ['b', 'c'],
    };
    mergePermissibleVals(first, second);
    expect(first).toEqual({
      slotOne: ['a', 'b'],
    });
    expect(second).toEqual({
      slotOne: ['b', 'c'],
    });
  });
});

describe('parseSlotPermissibleVals', () => {
  const enums = {
    FirstMenu: {
      permissible_values: {
        one: {},
        two: {},
      },
    },
    SecondMenu: {
      permissible_values: {
        three: {},
      },
    },
  };

  test('slots with distinct any_of ranges', () => {
    const slots = {
      firstSlot: {
        description: 'First slot',
        any_of: [{ range: 'FirstMenu' }],
      },
      secondSlot: {
        description: 'Second slot',
        any_of: [{ range: 'SecondMenu' }],
      },
    };
    expect(parseSlotPermissibleVals(slots, enums)).toEqual({
      firstSlot: ['one', 'two'],
      secondSlot: ['three'],
    });
  });

  test('multiple ranges for one slot', () => {
    const slots = {
      firstSlot: {
        description: 'First slot',
        any_of: [{ range: 'FirstMenu' }, { range: 'SecondMenu' }],
      },
    };
    expect(parseSlotPermissibleVals(slots, enums)).toEqual({
      firstSlot: ['one', 'two', 'three'],
    });
  });

  test('slots without any_of', () => {
    const slots = {
      firstSlot: {
        description: 'First slot',
      },
    };
    expect(parseSlotPermissibleVals(slots, enums)).toEqual({});
  });

  test('slots whose ranges have no permissible values', () => {
    const slots = {
      firstSlot: {
        description: 'First slot',
        any_of: [{ range: 'MissingMenu' }],
      },
    };
    expect(parseSlotPermissibleVals(slots, enums)).toEqual({});
  });

  test('slots with an empty any_of array', () => {
    const slots = {
      firstSlot: {
        description: 'First slot',
        any_of: [],
      },
    };
    expect(parseSlotPermissibleVals(slots, enums)).toEqual({});
  });

  test('empty slots', () => {
    expect(parseSlotPermissibleVals({}, enums)).toEqual({});
  });

  test('undefined enums', () => {
    const slots = {
      firstSlot: {
        description: 'First slot',
        any_of: [{ range: 'FirstMenu' }],
      },
    };
    expect(parseSlotPermissibleVals(slots, undefined)).toEqual({});
  });
});

describe('parseClassSlotUsagePermissibleVals', () => {
  const enums = {
    FirstMenu: {
      permissible_values: {
        one: {},
        two: {},
      },
    },
    SecondMenu: {
      permissible_values: {
        three: {},
      },
    },
  };

  test('defined and distinct class slot_usage entries', () => {
    const classes = {
      FirstClass: {
        slot_usage: {
          firstSlot: {
            any_of: [{ range: 'FirstMenu' }],
          },
          secondSlot: {
            any_of: [{ range: 'SecondMenu' }],
          },
        },
      },
    };
    expect(parseClassSlotUsagePermissibleVals(classes, enums)).toEqual({
      firstSlot: ['one', 'two'],
      secondSlot: ['three'],
    });
  });

  test('multiple ranges for one slot usage', () => {
    const classes = {
      FirstClass: {
        slot_usage: {
          firstSlot: {
            any_of: [{ range: 'FirstMenu' }, { range: 'SecondMenu' }],
          },
        },
      },
    };
    expect(parseClassSlotUsagePermissibleVals(classes, enums)).toEqual({
      firstSlot: ['one', 'two', 'three'],
    });
  });

  test('multiple classes', () => {
    const classes = {
      FirstClass: {
        slot_usage: {
          firstSlot: {
            any_of: [{ range: 'FirstMenu' }],
          },
        },
      },
      SecondClass: {
        slot_usage: {
          secondSlot: {
            any_of: [{ range: 'SecondMenu' }],
          },
        },
      },
    };
    expect(parseClassSlotUsagePermissibleVals(classes, enums)).toEqual({
      firstSlot: ['one', 'two'],
      secondSlot: ['three'],
    });
  });

  test('classes without slot_usage', () => {
    const classes = {
      FirstClass: {},
    };
    expect(parseClassSlotUsagePermissibleVals(classes, enums)).toEqual({});
  });

  test('slot usages without any_of', () => {
    const classes = {
      FirstClass: {
        slot_usage: {
          firstSlot: {},
        },
      },
    };
    expect(parseClassSlotUsagePermissibleVals(classes, enums)).toEqual({});
  });

  test('slot usages whose ranges have no permissible values', () => {
    const classes = {
      FirstClass: {
        slot_usage: {
          firstSlot: {
            any_of: [{ range: 'MissingMenu' }],
          },
        },
      },
    };
    expect(parseClassSlotUsagePermissibleVals(classes, enums)).toEqual({});
  });

  test('empty classes', () => {
    expect(parseClassSlotUsagePermissibleVals({}, enums)).toEqual({});
  });

  test('undefined enums', () => {
    const classes = {
      FirstClass: {
        slot_usage: {
          firstSlot: {
            any_of: [{ range: 'FirstMenu' }],
          },
        },
      },
    };
    expect(parseClassSlotUsagePermissibleVals(classes, undefined)).toEqual({});
  });
});

describe('parsePermissibleVals', () => {
  // eslint-disable-next-line jsdoc/require-jsdoc
  const addAnyOfVals = (slotName, anyOf, enums, permissibleVals) => {
    if (!anyOf) return;

    for (let i = 0; i < anyOf.length; i += 1) {
      const { range } = anyOf[i];

      if (Object.prototype.hasOwnProperty.call(enums, range)) {
        const rangeVals = Object.keys(enums[range].permissible_values);

        if (rangeVals.length > 0) {
          const existingVals = Object.hasOwn(permissibleVals, slotName)
            ? permissibleVals[slotName]
            : [];
          // eslint-disable-next-line no-param-reassign
          permissibleVals[slotName] = [
            ...new Set([...existingVals, ...rangeVals]),
          ];
        }
      }
    }
  };

  test('Valid permissibleVals pseudo-oracle', () => {
    fc.assert(
      fc.property(arbDHSchemaSchemaFixture, (fixture) => {
        const permissibleVals = {};

        const slotEntries = Object.entries(fixture.slots);
        for (let i = 0; i < slotEntries.length; i += 1) {
          const [slotName, slot] = slotEntries[i];
          addAnyOfVals(slotName, slot.any_of, fixture.enums, permissibleVals);
        }

        const classes = Object.values(fixture.classes);
        for (let i = 0; i < classes.length; i += 1) {
          const slotUsageEntries = Object.entries(classes[i].slot_usage || {});
          for (let j = 0; j < slotUsageEntries.length; j += 1) {
            const [slotName, slotUsage] = slotUsageEntries[j];
            addAnyOfVals(
              slotName,
              slotUsage.any_of,
              fixture.enums,
              permissibleVals
            );
          }
        }

        expect(parsePermissibleVals(fixture)).toStrictEqual(permissibleVals);
      })
    );
  });
});
