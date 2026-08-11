import Types from '../types.js';

/**
 * Convert a {@link Types.DHAnyOf} to a flat list of enumeration names.
 * @param {Types.DHAnyOf} anyOf - DHAnyOf object.
 * @param {Types.DHEnums } enums - DHEnums object.
 * @returns {string[]} Flat list of enumeration names.
 * @example
 * const a = [{ range: 'fooMenu' }, { range: 'barMenu' }];
 * // ['fooMenu', 'barMenu']
 * anyOfToVals(a);
 */
const anyOfToVals = (anyOf, enums) =>
  anyOf?.flatMap(({ range }) =>
    Object.keys(enums?.[range]?.permissible_values || {})
  ) || [];

/**
 * Merges multiple {@link Types.PermissibleVals} objects by key.
 * @param {...Types.PermissibleVals} permissibleValsObjects
 *  Zero or more PermissibleVals objects.
 * @returns {Types.PermissibleVals} Single merged PermissibleVals object.
 * @example
 * const a = { foo: ['ham', 'spam'], bar: ['x'] };
 * const b = { foo: ['spam', 'eggs'] };
 * // { foo: ['ham', 'spam', 'eggs'], bar: ['x'] }
 * mergePermissibleVals(a, b);
 */
const mergePermissibleVals = (...permissibleValsObjects) =>
  permissibleValsObjects.reduce((merged, permissibleVals) => {
    Object.entries(permissibleVals).forEach(([slotName, vals]) => {
      const existingVals = Object.hasOwn(merged, slotName)
        ? merged[slotName]
        : [];
      // eslint-disable-next-line no-param-reassign
      merged[slotName] = [...new Set([...existingVals, ...vals])];
    });

    return merged;
  }, {});

/**
 * Parses a {@link Types.DHSchema} into a {@link Types.PermissibleVals}.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.PermissibleVals} Parsed PermissibleVals object.
 */
const parsePermissibleVals = (dhSchema) => {
  const slotEntries = Object.entries(dhSchema.slots);

  const slotUsageEntries = Object.values(dhSchema.classes).flatMap(
    ({ slot_usage: slotUsage }) => Object.entries(slotUsage || {})
  );

  const permissibleValsObjects = [...slotEntries, ...slotUsageEntries].map(
    ([slotName, { any_of: anyOf }]) => {
      const vals = anyOfToVals(anyOf, dhSchema.enums);

      return vals.length ? { [slotName]: vals } : {};
    }
  );

  return mergePermissibleVals(...permissibleValsObjects);
};

export { anyOfToVals, mergePermissibleVals };

export default parsePermissibleVals;
