import { z } from 'zod';

const DHSchemaSchema = z
  .object({
    slots: z.record(
      z.string(),
      z.object({
        any_of: z.array(z.object({ range: z.string() })),
      })
    ),
    enums: z.record(
      z.string(),
      z.object({
        permissible_values: z.array(z.string()),
      })
    ),
  })
  .refine((obj) => {
    const enumKeys = new Set(Object.keys(obj.enums));
    // Check that every range exists in enums
    return Object.values(obj.slots).every((slot) =>
      slot.any_of.every((anyOf) => enumKeys.has(anyOf.range))
    );
  });

export default DHSchemaSchema;
