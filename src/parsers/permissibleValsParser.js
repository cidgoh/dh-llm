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

export { anyOfToVals };

export default parsePermissibleVals;
