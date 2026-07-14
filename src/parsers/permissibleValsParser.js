import Types from '../types';

/**
 * TODO
 * @param {Types.DHAnyOf} anyOf - DHAnyOf object.
 * @param {Types.DHEnums } enums - DHEnums object.
 * @returns {string[]} TODO
 */
const anyOfToVals = (anyOf, enums) =>
  anyOf?.flatMap(({ range }) =>
    Object.keys(enums?.[range]?.permissible_values || {})
  ) || [];

/**
 * TODO
 * @param {...Types.PermissibleVals} permissibleValsObjects
 *  Zero or more PermissibleVals objects.
 * @returns {Types.PermissibleVals} TODO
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
 * @returns {Types.PermissibleVals} Parsed permissible values object.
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
