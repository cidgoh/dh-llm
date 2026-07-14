import { z } from 'zod';

const DHSchemaSchema = z.object({
  classes: z.record(
    z.string(),
    z.object({
      slot_usage: z
        .record(
          z.string(),
          z.object({
            any_of: z.array(z.object({ range: z.string() })).optional(),
          })
        )
        .optional(),
    })
  ),
  slots: z.record(
    z.string(),
    z.object({
      description: z.string(),
      any_of: z.array(z.object({ range: z.string() })).optional(),
    })
  ),
  enums: z.record(
    z.string(),
    z.object({
      permissible_values: z.record(z.string(), z.any()),
    })
  ),
});

export default DHSchemaSchema;
