import Types from '../types';

/**
 * Generates a map of permissible values for any slots whose any_of ranges point
 * to enum properties with at least one permissible value.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.PermissibleVals} Permissible values for slots with
 *  ranges pointing to enums.
 */
const parsePermissibleVals = (dhSchema) => {
  const result = {};

  Object.entries(dhSchema.slots).forEach(([slotName, slotDef]) => {
    if (!slotDef.any_of) return;

    const slotValues = [];

    slotDef.any_of.forEach(({ range }) => {
      if (!Object.prototype.hasOwnProperty.call(dhSchema.enums, range)) return;

      const enumDef = dhSchema.enums[range];
      slotValues.push(...Object.keys(enumDef.permissible_values));
    });

    if (slotValues.length > 0) {
      result[slotName] = slotValues;
    }
  });

  return result;
};

export default parsePermissibleVals;
