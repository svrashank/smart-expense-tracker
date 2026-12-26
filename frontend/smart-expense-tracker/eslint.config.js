import js from '@eslint/js'
import globals from 'globals'
import reactHooks from 'eslint-plugin-react-hooks'
import reactRefresh from 'eslint-plugin-react-refresh'
import tseslint from 'typescript-eslint'
import { globalIgnores } from 'eslint/config'

export default tseslint.config([
  globalIgnores(['dist']),
  {
    files: ['**/*.{ts,tsx}'],
    extends: [
      js.configs.recommended,
      tseslint.configs.recommended,
      reactHooks.configs['recommended-latest'],
      reactRefresh.configs.vite,
    ],
    languageOptions: {
      ecmaVersion: 2020,
      globals: globals.browser,
    },
    rules: {
      // The cache key is the function itself, and an inline arrow is a new function on
      // every render, so it would fetch forever (src/hooks/useApi.ts).
      'no-restricted-syntax': ['error', {
        selector: "CallExpression[callee.name='useApi'] > :matches(ArrowFunctionExpression, FunctionExpression):first-child",
        message: 'Pass the API function and its arguments: useApi(listBudgets, [month, year]).',
      }],
    },
  },
])
