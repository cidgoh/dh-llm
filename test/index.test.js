import toMatchRBOSnapshot from './helpers/snapshot_helpers/rboSnapshot.js';
import registerMappingEvaluationTests from './helpers/test-registration/registerMappingEvaluationTests.js';
// import registerDataHarmonizerSlotTests from
// './helpers/test-registration/registerDataHarmonizerSlotTests.js';

expect.extend({ toMatchRBOSnapshot });

const generateGolden = process.env.GENERATE_GOLDEN === 'true';

describe('MappingEvaluationResolver', () => {
  registerMappingEvaluationTests(generateGolden);
});

// describe('DataHarmonizerSlotResolver', () => {
//   registerDataHarmonizerSlotTests(generateGolden);
// });
