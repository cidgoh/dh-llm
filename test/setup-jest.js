const OLD_ENV = process.env;

beforeEach(() => {
  process.env = { ...OLD_ENV };
  process.env.OPENAI_API_KEY = 'fake-api-key';
});

afterEach(() => {
  process.env = OLD_ENV;
});
