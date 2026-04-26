import Types from '../types';

/**
 * Generates a map of slot descriptions for all slots in the DHSchema.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.DHSlotDescriptions} Mapping from slot names to their
 *  descriptions.
 */
const parseSlotDescriptions = (dhSchema) =>
  // TODO similar to parsePermissibleVals; abstract if third occurrence
  Object.fromEntries(
    Object.entries(dhSchema.slots).map(([slotName, { description }]) => [
      slotName,
      description,
    ])
  );

export default parseSlotDescriptions;
