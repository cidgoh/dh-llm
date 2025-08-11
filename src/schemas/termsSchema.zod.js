import { z } from 'zod';

const TermsSchema = z.object({
  slot: z.string().min(1),
  terms: z.array(z.string().min(1)),
});

export default TermsSchema;
