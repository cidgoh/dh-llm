module.exports = {
  env: {
    node: true,
    es2022: true,
    jest: true,
  },
  extends: ['airbnb-base', 'prettier', 'plugin:jsdoc/recommended'],
  parserOptions: {
    ecmaVersion: 'latest',
    sourceType: 'module',
  },
  rules: {
    'max-len': [
      'error',
      {
        code: 80,
        ignorePattern: '^import\\s.+\\sfrom\\s.+;$',
      },
    ],
    'import/extensions': ['error', { js: 'always' }],
    'jsdoc/require-description': 'error',
    'jsdoc/require-returns-type': 'error',
    'jsdoc/check-tag-names': 'error',
    'jsdoc/require-jsdoc': [
      'error',
      {
        require: {
          ArrowFunctionExpression: true,
          FunctionDeclaration: true,
          MethodDefinition: true,
          ClassDeclaration: true,
        },
      },
    ],
  },
  settings: {
    jsdoc: {
      tagNamePreference: {
        async: false,
      },
    },
  },
};
