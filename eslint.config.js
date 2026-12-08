// Strenge ESLint-Konfiguration: Empfehlungen von ESLint und SonarJS (Fehler und riskante Muster)
// plus zusätzliche Regeln gegen typische Fallen. Läuft in der CI, Warnungen zählen als Fehler.
const js = require('@eslint/js');
const globals = require('globals');
const sonarjs = require('eslint-plugin-sonarjs');

const strict = {
  eqeqeq: ['error', 'always'],
  curly: ['error', 'multi-line'],
  'no-var': 'error',
  'prefer-const': 'error',
  'no-shadow': 'error',
  'no-param-reassign': 'error',
  'no-unused-vars': ['error', { args: 'after-used', caughtErrors: 'all' }],
  'no-unused-expressions': 'error',
  'no-use-before-define': ['error', { functions: false }],
  'no-empty': ['error', { allowEmptyCatch: true }],
  'no-implicit-coercion': ['error', { allow: ['!!'] }],
  'no-implicit-globals': 'error',
  'no-throw-literal': 'error',
  'no-else-return': 'error',
  'no-lonely-if': 'error',
  'no-useless-return': 'error',
  'no-useless-concat': 'error',
  'no-new-wrappers': 'error',
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-return-assign': 'error',
  'no-self-compare': 'error',
  'no-sequences': 'error',
  'no-template-curly-in-string': 'error',
  'no-unmodified-loop-condition': 'error',
  'no-unreachable-loop': 'error',
  'no-constant-binary-expression': 'error',
  'array-callback-return': 'error',
  'default-param-last': 'error',
  'dot-notation': 'error',
  'object-shorthand': 'error',
  'prefer-arrow-callback': ['error', { allowNamedFunctions: true }],
  'prefer-rest-params': 'error',
  'prefer-spread': 'error',
  'consistent-return': 'error'
};

module.exports = [
  { ignores: ['index.html', 'node_modules/', 'icons-raw/', 'coverage/'] },
  js.configs.recommended,
  sonarjs.configs.recommended,
  {
    linterOptions: { reportUnusedDisableDirectives: 'error' },
    languageOptions: { ecmaVersion: 2024, sourceType: 'commonjs', globals: { ...globals.node } },
    rules: strict
  },
  {
    // Frontend: wird als klassisches <script> in die Seite eingesetzt und für Tests per require geladen
    files: ['src/**/*.js'],
    languageOptions: { sourceType: 'script', globals: { ...globals.browser, module: 'readonly' } }
  }
];
