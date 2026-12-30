import js from '@eslint/js';
import ts from 'typescript-eslint';

export default ts.config(
  { ignores: ['dist', 'dist-helper', 'coverage', 'docs', 'playwright-report', 'test-results', 'sw.template.js', 'helper', 'public'] },
  js.configs.recommended,
  ...ts.configs.recommendedTypeChecked,
  { languageOptions: { parserOptions: { projectService: { allowDefaultProject: ['eslint.config.js'] }, tsconfigRootDir: import.meta.dirname } } },
  {
    files: ['src/**/*.{ts,tsx}'],
    rules: {
      'no-restricted-syntax': ['error',
        { selector: "JSXAttribute[name.name='dangerouslySetInnerHTML']", message: 'Never insert raw HTML.' },
        { selector: "MemberExpression[property.name=/^(innerHTML|outerHTML|insertAdjacentHTML)$/]", message: 'Never insert raw HTML.' }],
      'no-restricted-globals': ['error', { name: 'fetch', message: 'Only src/remote may use the network.' }, { name: 'XMLHttpRequest', message: 'The app is local only.' }, { name: 'WebSocket', message: 'The app is local only.' }],
      'no-eval': 'error', '@typescript-eslint/no-implied-eval': 'error',
    },
  },
  // The one folder that may use the network, and only to reach the owner's helper and the owner's own GitHub repository.
  { files: ['src/remote/**/*.ts'], rules: { 'no-restricted-globals': 'off' } },
  // Test tools bring their own copy of the browser types, so a cast is needed with some versions and not with others.
  { files: ['tests/**/*.ts'], rules: { '@typescript-eslint/no-unnecessary-type-assertion': 'off' } },
  { files: ['eslint.config.js'], ...ts.configs.disableTypeChecked },
);
