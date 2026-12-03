import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import reactHooks from 'eslint-plugin-react-hooks';
import reactRefresh from 'eslint-plugin-react-refresh';
import globals from 'globals';
import tseslint from 'typescript-eslint';

const restrictImports = (...patterns) => ({
  '@typescript-eslint/no-restricted-imports': [
    'error',
    {
      patterns: [
        {
          group: ['**/api/src/**'],
          allowTypeImports: true,
          message: 'Use "import type" for anything from apps/api.',
        },
        ...patterns,
      ],
    },
  ],
});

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
  {
    files: ['src/{components,hooks,lib,i18n}/**/*.{ts,tsx}'],
    rules: restrictImports({
      group: ['**/features/**'],
      message: 'Shared code must not import from a feature.',
    }),
  },
  ...features.map((feature) => ({
    files: [`src/features/${feature}/**/*.{ts,tsx}`],
    rules: restrictImports({
      regex: `^(\\.\\./)+(features/)?(${features.filter((other) => other !== feature).join('|')})(/|$)`,
      message: 'A feature must not import from another feature.',
    }),
  })),
]);
