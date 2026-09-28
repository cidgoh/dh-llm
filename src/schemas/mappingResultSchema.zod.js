import { z } from 'zod';

const MappingResultSchema = z.record(z.string(), z.array(z.string()));

export default MappingResultSchema;
