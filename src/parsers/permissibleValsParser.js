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
      // eslint-disable-next-line no-param-reassign
      merged[slotName] = [...new Set([...(merged[slotName] || []), ...vals])];
    });

    return merged;
  }, {});

/**
 * TODO
 * @param {Types.DHSlots} slots - DHSlots object.
 * @param {Types.DHEnums} enums - DHEnums object.
 * @returns {Types.PermissibleVals} TODO
 */
const parseSlotPermissibleVals = (slots, enums) =>
  Object.fromEntries(
    Object.entries(slots)
      .map(([slotName, { any_of: anyOf }]) => [
        slotName,
        anyOfToVals(anyOf, enums),
      ])
      .filter(([, vals]) => vals.length)
  );

/**
 * Parses a {@link Types.DHSchema} into a {@link Types.PermissibleVals}.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.PermissibleVals} Parsed permissible values object.
 */
const parsePermissibleVals = (dhSchema) =>
  Object.fromEntries(
    Object.entries(dhSchema.slots)
      .map(([slotName, { any_of: anyOf }]) => {
        const vals =
          anyOf?.flatMap(({ range }) =>
            Object.keys(dhSchema.enums?.[range]?.permissible_values || [])
          ) || [];
        return [slotName, vals];
      })
      .filter(([, vals]) => vals.length)
  );

export { anyOfToVals, mergePermissibleVals, parseSlotPermissibleVals };

export default parsePermissibleVals;
