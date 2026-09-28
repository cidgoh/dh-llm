import { z } from 'zod';

const MappingRequestSchema = z.strictObject({
  fieldName: z.string(),
  fieldDescription: z.string(),
  inputTerms: z.array(z.string()),
  targetTerms: z.array(z.string()),
});

export default MappingRequestSchema;
