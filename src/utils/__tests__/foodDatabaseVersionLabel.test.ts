import { foodDatabaseVersionLabel } from '../foodDatabaseVersionLabel';

it.each([
  ['2.0.0+20260719T091437Z', '2.0.0'],
  ['v2.1.0-build.42+abcdef', '2.1.0'],
  ['2.1.0', '2.1.0'],
  ['2026-06', '2026-06'],
])('formats %s as %s', (version, expected) => {
  expect(foodDatabaseVersionLabel(version)).toBe(expected);
});
