import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

// Import rules (docs/architecture/decisions.md). A later block replaces the options of an earlier one for the
// same file, so every call repeats the API rule.
const restrictImports = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      patterns: [
        // The web app may take only types from the API.
        { group: ['**/api/src/**'], allowTypeImports: true, message: 'Use "import type" for anything from apps/api.' },
        ...patterns,
      ],
    },
  ],
});

// The folders of src/features/. Add a new feature here.
const features = ['auth', 'dashboard', 'session'];

export default defineConfig([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs.flat.recommended,
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2023,
      globals: globals.browser,
      parserOptions: { tsconfigRootDir: import.meta.dirname },
    },
    rules: restrictImports(),
  },
  // Shared code does not know about features.
  {
    files: ['src/{components,hooks,lib,i18n}/**/*.{ts,tsx}'],
    rules: restrictImports({ group: ['**/features/**'], message: 'Shared code must not import from a feature.' }),
  },
  // A feature does not import from another feature. A regex, so that apps/api/src/auth is not caught.
  ...features.map((feature) => ({
    files: [`src/features/${feature}/**/*.{ts,tsx}`],
    rules: restrictImports({
      regex: `^(\\.\\./)+(features/)?(${features.filter((other) => other !== feature).join('|')})(/|$)`,
      message: 'A feature must not import from another feature.',
    }),
  })),
]);
