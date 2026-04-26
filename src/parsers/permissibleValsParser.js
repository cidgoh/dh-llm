import Types from '../types';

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

export default parsePermissibleVals;
