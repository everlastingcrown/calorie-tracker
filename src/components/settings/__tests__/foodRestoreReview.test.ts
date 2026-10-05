import { Alert } from 'react-native';
import { reviewFoodReferences, showMissingFoodSourcesPrompt } from '../foodRestoreReview';
import type { MissingFoodSource } from '@/services/import/ImportService';

const sources: MissingFoodSource[] = [
  {
    databaseId: 'food-seed:old',
    databaseName: 'Offline foods (old)',
    sourceType: 'bundled_seed',
    countryCode: 'US',
    missingFoodIds: ['apple'],
    foodIssues: [
      {
        foodId: 'apple',
        foodName: 'Apple',
        reason: 'calories or macros changed; release old → new',
        missing: false,
      },
    ],
  },
];
let alert: jest.SpyInstance;
beforeEach(() => {
  alert = jest.spyOn(Alert, 'alert').mockImplementation(() => undefined);
});
afterEach(() => {
  alert.mockRestore();
});

it.each([
  ['Abort restore', 'abort'],
  ['Skip affected foods', 'skip'],
  ['Use installed nutrition', 'use_installed'],
])('resolves the native %s choice', async (label, policy) => {
  const result = reviewFoodReferences(sources);
  const [title, message, actions, options] = alert.mock.calls[0];
  expect(title).toBe('Review backup foods');
  expect(message).toContain('Apple (apple): calories or macros changed; release old → new');
  expect(message).toContain('historical totals');
  expect(options).toEqual({ cancelable: false });
  actions.find((action: { text: string }) => action.text === label).onPress();
  await expect(result).resolves.toBe(policy);
});

it('does not offer substitution for a missing food', () => {
  const missing = [
    {
      ...sources[0],
      foodIssues: [
        { ...sources[0].foodIssues![0], reason: 'missing on this device', missing: true },
      ],
    },
  ];
  showMissingFoodSourcesPrompt(missing, jest.fn(), jest.fn());
  expect(alert.mock.calls[0][2].map((action: { text: string }) => action.text)).toEqual([
    'Abort restore',
    'Skip affected foods',
  ]);
});
