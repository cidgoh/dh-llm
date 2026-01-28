import Types from '../types';

/**
 * Generates a map of permissible values for any slots whose any_of ranges point
 * to enum properties with at least one permissible value.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.PermissibleVals} Permissible values for slots with
 *  ranges pointing to enums.
 */
const parsePermissibleVals = (dhSchema) =>
  Object.entries(dhSchema.slots).reduce(
    (result, [slotName, { any_of: anyOf }]) => {
      const vals =
        anyOf?.flatMap(({ range }) =>
          Object.keys(dhSchema.enums?.[range]?.permissible_values || [])
        ) || [];

      if (vals.length === 0) return result;

      const next = Object.create(null);
      Object.assign(next, result, { [slotName]: vals });
      return next;
    },
    Object.create(null)
  );

export default parsePermissibleVals;
