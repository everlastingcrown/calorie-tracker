const mockDb = {};
const mockFindByDate = jest.fn();
const mockGetSuggestions = jest.fn();
let mockPlatformOS = 'ios';

jest.mock('react-native', () => ({
  Platform: {
    get OS() {
      return mockPlatformOS;
    },
  },
}));

jest.mock('@/db/database', () => ({
  getDatabase: jest.fn(() => mockDb),
}));

jest.mock('@/db/repositories/DiaryRepository', () => ({
  DiaryRepository: jest.fn().mockImplementation(() => ({
    findByDate: mockFindByDate,
  })),
}));

jest.mock('@/db/repositories/PairingRepository', () => ({
  PairingRepository: jest.fn().mockImplementation(() => ({
    getSuggestions: mockGetSuggestions,
  })),
}));

import { getDatabase } from '@/db/database';
import { useSuggestionStore } from '../suggestionStore';

describe('suggestionStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockPlatformOS = 'ios';
    useSuggestionStore.setState({
      activeMealType: null,
      suggestions: [],
      dismissedIds: [],
    });
  });

  it('does not load suggestions on web', () => {
    mockPlatformOS = 'web';

    useSuggestionStore.getState().loadSuggestionsForMeal('usda-2090362', 'breakfast', '2026-05-17');

    expect(getDatabase).not.toHaveBeenCalled();
    expect(useSuggestionStore.getState()).toMatchObject({
      activeMealType: null,
      suggestions: [],
      dismissedIds: [],
    });
  });

  it('loads suggestions using current meal foods for exclusion', () => {
    mockFindByDate.mockReturnValue([
      {
        id: 'today-chicken',
        foodId: 'usda-2090362',
        date: '2026-05-17',
        mealType: 'breakfast',
        quantityG: 85,
        createdAt: '2026-05-17T08:00:00.000Z',
      },
      {
        id: 'today-snack',
        foodId: 'coffee',
        date: '2026-05-17',
        mealType: 'snack',
        quantityG: 250,
        createdAt: '2026-05-17T10:00:00.000Z',
      },
    ]);
    mockGetSuggestions.mockReturnValue([{ foodId: 'usda-2407802', coCount: 4, avgQuantityG: 76 }]);

    useSuggestionStore.getState().loadSuggestionsForMeal('usda-2090362', 'breakfast', '2026-05-17');

    expect(mockFindByDate).toHaveBeenCalledWith('2026-05-17');
    expect(mockGetSuggestions).toHaveBeenCalledWith('usda-2090362', 'breakfast', ['usda-2090362']);
    expect(useSuggestionStore.getState()).toMatchObject({
      activeMealType: 'breakfast',
      suggestions: [{ foodId: 'usda-2407802', coCount: 4, avgQuantityG: 76 }],
      dismissedIds: [],
    });
  });

  it('clears dismissedIds when loading suggestions for a new meal session', () => {
    mockFindByDate.mockReturnValue([]);
    mockGetSuggestions.mockReturnValue([{ foodId: 'usda-2407802', coCount: 4, avgQuantityG: 76 }]);

    useSuggestionStore.setState({ dismissedIds: ['prior-dismissal'] });
    useSuggestionStore.getState().loadSuggestionsForMeal('usda-2090362', 'breakfast', '2026-05-17');

    expect(mockGetSuggestions).toHaveBeenCalledWith('usda-2090362', 'breakfast', []);
    expect(useSuggestionStore.getState().dismissedIds).toEqual([]);
  });

  it('removes only the dismissed suggestion and records its food id', () => {
    useSuggestionStore.setState({
      activeMealType: 'breakfast',
      suggestions: [
        { foodId: 'usda-2407802', coCount: 4, avgQuantityG: 76 },
        { foodId: 'toast', coCount: 3, avgQuantityG: 42 },
      ],
      dismissedIds: ['prior-dismissal'],
    });

    useSuggestionStore.getState().dismissSuggestion('usda-2407802');

    expect(useSuggestionStore.getState()).toMatchObject({
      activeMealType: 'breakfast',
      suggestions: [{ foodId: 'toast', coCount: 3, avgQuantityG: 42 }],
      dismissedIds: ['prior-dismissal', 'usda-2407802'],
    });
  });

  it('in-session dismissals are not carried to the next loadSuggestionsForMeal call', () => {
    mockFindByDate.mockReturnValue([]);
    mockGetSuggestions.mockReturnValue([{ foodId: 'usda-2407802', coCount: 4, avgQuantityG: 76 }]);

    useSuggestionStore.getState().loadSuggestionsForMeal('usda-2090362', 'breakfast', '2026-05-17');
    useSuggestionStore.getState().dismissSuggestion('usda-2407802');

    expect(useSuggestionStore.getState().dismissedIds).toEqual(['usda-2407802']);

    mockGetSuggestions.mockReturnValue([{ foodId: 'another-food', coCount: 2, avgQuantityG: 100 }]);
    useSuggestionStore.getState().loadSuggestionsForMeal('coffee', 'snack', '2026-05-18');

    expect(useSuggestionStore.getState().dismissedIds).toEqual([]);
    expect(mockGetSuggestions).toHaveBeenLastCalledWith('coffee', 'snack', []);
  });

  it('clears dismissed suggestion ids when clearing suggestions', () => {
    useSuggestionStore.setState({
      activeMealType: 'breakfast',
      suggestions: [{ foodId: 'usda-2407802', coCount: 4, avgQuantityG: 76 }],
      dismissedIds: ['usda-2407802'],
    });

    useSuggestionStore.getState().clearSuggestions();

    expect(useSuggestionStore.getState()).toMatchObject({
      activeMealType: null,
      suggestions: [],
      dismissedIds: [],
    });
  });
});
