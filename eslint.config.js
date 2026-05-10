const { FlatCompat } = require('@eslint/eslintrc');
const prettier = require('eslint-config-prettier');

const compat = new FlatCompat();

module.exports = [
  ...compat.extends('eslint-config-expo'),
  prettier,
  {
    ignores: ['node_modules/**', '.expo/**', 'android/**', 'ios/**', 'dist/**', 'web-build/**'],
  },
];
