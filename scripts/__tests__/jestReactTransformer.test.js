const { it, expect } = require('@jest/globals');
const transformer = require('../jestReactTransformer');

it('enables React test exports without changing the process environment', () => {
  const environment = process.env.NODE_ENV;
  const source = `
    "production" !== process.env.NODE_ENV &&
      (module.exports = { act: () => 'flushed' });
  `;
  const { code } = transformer.process(source);
  const reactModule = { exports: {} };
  new Function('module', code)(reactModule);

  expect(reactModule.exports.act()).toBe('flushed');
  expect(process.env.NODE_ENV).toBe(environment);
});

it('preserves bundle code that does not reference NODE_ENV', () => {
  const source = 'module.exports = { version: "19.2.0" };';
  expect(transformer.process(source)).toEqual({ code: source });
});
