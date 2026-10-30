// =============================================================================
// Name:             eslint.config.js
// Author:           Rocky Cooper (id10tmau5)
// Version:          0.0.1
// Description:      ESLint rules for every TypeScript file in the repo:
//                   type-aware TypeScript checks, React hooks rules,
//                   accessibility rules (jsx-a11y), and project security
//                   rules that ban raw HTML insertion and eval outright.
// Requirements:     ESLint 9, typescript-eslint 8, eslint-plugin-react-hooks 7,
//                   eslint-plugin-jsx-a11y 6
// Associated Files: tsconfig.base.json, package.json, docs/STYLE-GUIDE.md
// SPDX-License-Identifier: AGPL-3.0-or-later
// =============================================================================

import js from '@eslint/js';
import jsxA11y from 'eslint-plugin-jsx-a11y';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';
import tseslint from 'typescript-eslint';

/** Security rules shared by every file (see docs/STYLE-GUIDE.md, Security). */
const securityRules = {
  'no-eval': 'error',
  'no-implied-eval': 'error',
  'no-new-func': 'error',
  'no-restricted-properties': [
    'error',
    { property: 'innerHTML', message: 'Insert text with textContent or React; raw HTML is banned (XSS).' },
    { property: 'outerHTML', message: 'Raw HTML is banned (XSS).' },
    { property: 'insertAdjacentHTML', message: 'Raw HTML is banned (XSS).' },
    { object: 'document', property: 'write', message: 'document.write is banned.' },
  ],
  'no-restricted-syntax': [
    'error',
    {
      selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']",
      message: 'dangerouslySetInnerHTML is banned; render text instead (XSS).',
    },
  ],
};

export default tseslint.config(
  // Generated or third-party output is never linted.
  { ignores: ['**/dist/**', '**/pkg/**', '**/node_modules/**', '**/coverage/**', '**/playwright-report/**', '**/test-results/**', 'target/**'] },

  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
      globals: { ...globals.browser },
    },
    rules: {
      ...securityRules,
      // Unused values are usually bugs; a leading underscore marks deliberate ones.
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-explicit-any': 'error',
      eqeqeq: ['error', 'always'],
    },
  },

  // React components: hooks rules and accessibility rules.
  {
    files: ['**/*.tsx'],
    plugins: { 'react-hooks': reactHooks, 'jsx-a11y': jsxA11y },
    rules: {
      ...reactHooks.configs['recommended-latest'].rules,
      ...jsxA11y.flatConfigs.recommended.rules,
      // role="application" is a focusable widget in ARIA (the 3D views take
      // keyboard input), so it may carry tabIndex like tabpanel can.
      'jsx-a11y/no-noninteractive-tabindex': ['error', { tags: [], roles: ['tabpanel', 'application'], allowExpressionValues: true }],
    },
  },

  // Plain JavaScript (build scripts, this file) runs in Node and isn't type-checked.
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      // Keep disableTypeChecked's parser options (they switch the project
      // service off); only the globals are added here.
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: { ...globals.node },
    },
  },

  // The service worker runs in its own global scope, not Node or a page.
  {
    files: ['**/pwa/service-worker.js'],
    languageOptions: { globals: { ...globals.serviceworker } },
  },

  // Tests and Node-side config files may use Node globals.
  {
    files: ['**/test/**', '**/*.test.ts', '**/*.test.tsx', '**/e2e/**', '**/*.config.ts'],
    languageOptions: { globals: { ...globals.node } },
  },
);
