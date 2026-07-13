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
      const permissibleVals = {};
      const slotsKeys = Object.keys(fixture.slots);

      for (let i = 0; i < slotsKeys.length; i += 1) {
        let atLeastOnePermissibleVal = false;
        const slotName = slotsKeys[i];
        const slot = fixture.slots[slotName];

        if (Object.prototype.hasOwnProperty.call(slot, 'any_of')) {
          for (let j = 0; j < slot.any_of.length; j += 1) {
            const { range } = slot.any_of[j];

            if (Object.prototype.hasOwnProperty.call(fixture.enums, range)) {
              const rangeVals = Object.keys(
                fixture.enums[range].permissible_values
              );

              if (rangeVals.length > 0) {
                let newVals;
                if (!atLeastOnePermissibleVal) {
                  newVals = rangeVals;
                  atLeastOnePermissibleVal = true;
                } else {
                  newVals = permissibleVals[slotName].concat(rangeVals);
                }
                Object.defineProperty(permissibleVals, slotName, {
                  value: newVals,
                  writable: true,
                  enumerable: true,
                  configurable: true,
                });
              }
            }
          }
        }
      }

      expect(parsePermissibleVals(fixture)).toStrictEqual(permissibleVals);
    })
  );
});
