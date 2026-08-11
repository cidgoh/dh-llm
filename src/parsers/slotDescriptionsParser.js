import Types from '../types.js';

/**
 * Parses a {@link Types.DHSchema} into a {@link Types.DHSlotDescriptions}.
 * @param {Types.DHSchema} dhSchema - DHSchema object.
 * @returns {Types.DHSlotDescriptions} Parsed DHSlotDescriptions object.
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
