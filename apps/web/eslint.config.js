import js from '@eslint/js';
import { defineConfig, globalIgnores } from 'eslint/config';
import betterTailwindcss from 'eslint-plugin-better-tailwindcss';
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

const features = [
  'analytics',
  'auth',
  'collections',
  'dashboard',
  'history',
  'progress',
  'session',
];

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
  {
    files: ['src/**/*.{ts,tsx}'],
    plugins: { 'better-tailwindcss': betterTailwindcss },
    settings: {
      'better-tailwindcss': {
        cwd: import.meta.dirname,
        entryPoint: 'src/index.css',
        selectors: {
          extends: [
            { kind: 'callee', name: '^classes$', match: [{ type: 'strings' }] },
            {
              kind: 'variable',
              name: '^(.*Class|columns|variants|tones|card)$',
              match: [{ type: 'strings' }, { type: 'objectValues' }],
            },
          ],
        },
      },
    },
    rules: {
      'better-tailwindcss/enforce-consistent-line-wrapping': [
        'error',
        { printWidth: 80, indent: 2, strictness: 'loose' },
      ],
      'better-tailwindcss/no-duplicate-classes': 'error',
      'better-tailwindcss/no-unnecessary-whitespace': 'error',
    },
  },
]);
