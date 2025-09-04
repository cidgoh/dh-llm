import { z } from 'zod';

/**
 * @typedef {object} DHSchema
 * @property {{[key: string]: { any_of: { range: string }[] }}} slots - Mapping
 *  of slot names to their definitions. We currently only consider slots with
 *  menus. Range values should exist as top level keys in enums.
 * @property {{[key: string]: { permissible_values: string[] }}} enums - Mapping
 *  of enum names to their permissible values.
 */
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
