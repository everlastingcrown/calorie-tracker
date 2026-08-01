import { DiaryScreen } from '../DiaryScreen';
import { DiaryScreenContent } from '../DiaryScreenContent';

jest.mock('../DiaryScreenContent', () => ({
  DiaryScreenContent: jest.fn(() => null),
}));

describe('DiaryScreen', () => {
  it('preserves the public route component while delegating diary concerns', () => {
    const screen = DiaryScreen();

    expect(screen.type).toBe(DiaryScreenContent);
    expect(screen.props).toEqual({});
  });
});
