import { formatDateLabel, formatMacroLine } from '../diaryScreenHelpers';

describe('diary screen helpers', () => {
  it('formats relative diary dates', () => {
    expect(formatDateLabel('2026-07-29', '2026-07-29')).toBe('Today');
    expect(formatDateLabel('2026-07-28', '2026-07-29')).toBe('Yesterday');
  });

  it('formats a compact macro summary', () => {
    expect(formatMacroLine({ protein: 12, carbs: 20.5, fat: 7 })).toBe('P 12g · C 20.5g · F 7g');
  });
});
