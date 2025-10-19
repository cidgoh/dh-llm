const OLD_ENV = process.env;

beforeEach(() => {
  if (expect.getState().testPath?.includes('test/index.test.js')) return;
  process.env = { ...OLD_ENV };
  process.env.OPENAI_API_KEY = 'fake-api-key';
});

afterEach(() => {
  process.env = OLD_ENV;
});
