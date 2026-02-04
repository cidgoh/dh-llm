import Types from '../types';

/**
 * Generates a map of slot descriptions for all slots in the DHSchema.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.SlotDescriptions} Mapping from slot names to their
 *  descriptions.
 */
const parseSlotDescriptions = (dhSchema) =>
  Object.entries(dhSchema.slots).reduce((acc, [slotName, { description }]) => {
    acc[slotName] = description;
    return acc;
  }, Object.create(null)); // create null object (fix prototype pollution)
// this passes all tests.
export default parseSlotDescriptions;

/* PREVIOUS CODE
const parseSlotDescriptions = (dhSchema) =>
  // TODO similar to parsePermissibleVals; abstract if third occurrence
  Object.fromEntries(
    Object.entries(dhSchema.slots).map(([slotName, { description }]) => [
      slotName,
      description,
    ])
  );

export default parseSlotDescriptions;
*/
