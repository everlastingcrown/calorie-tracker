import { installMockLocalStorage } from '../testUtils/webStorageTestUtils';

const mockDb = {
  getFirstSync: jest.fn(),
  runSync: jest.fn(),
};

function loadFavoriteFoodStore(platform: 'ios' | 'web' = 'web') {
  jest.resetModules();
  jest.doMock('react-native', () => ({
    Platform: { OS: platform },
  }));
  jest.doMock('@/db/database', () => ({
    getDatabase: jest.fn(() => mockDb),
  }));
  return require('../favoriteFoodStore') as typeof import('../favoriteFoodStore');
}

describe('favoriteFoodStore', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    installMockLocalStorage();
    globalThis.localStorage.clear();
  });

  it('persists favorite food ids to web storage', () => {
    const { useFavoriteFoodStore } = loadFavoriteFoodStore('web');

    useFavoriteFoodStore.getState().toggleFavoriteFood('oats');

    expect(useFavoriteFoodStore.getState().favoriteFoodIds).toEqual(['oats']);
    expect(globalThis.localStorage.getItem('calorie-tracker:favoriteFoodIds')).toBe(
      JSON.stringify(['oats'])
    );

    const reloaded = loadFavoriteFoodStore('web');
    reloaded.useFavoriteFoodStore.getState().loadFavorites();

    expect(reloaded.useFavoriteFoodStore.getState().favoriteFoodIds).toEqual(['oats']);
  });

  it('removes an already favorited food id', () => {
    const { useFavoriteFoodStore } = loadFavoriteFoodStore('web');

    useFavoriteFoodStore.setState({ favoriteFoodIds: ['oats', 'yogurt'] });
    useFavoriteFoodStore.getState().toggleFavoriteFood('oats');

    expect(useFavoriteFoodStore.getState().favoriteFoodIds).toEqual(['yogurt']);
  });

  it('persists favorite food ids to native app preferences', () => {
    delete (globalThis as { localStorage?: Storage }).localStorage;
    mockDb.getFirstSync.mockReturnValue({
      value: JSON.stringify(['missing-branded-food', 'eggs']),
    });
    const { useFavoriteFoodStore } = loadFavoriteFoodStore('ios');

    useFavoriteFoodStore.getState().loadFavorites();
    useFavoriteFoodStore.getState().toggleFavoriteFood('oats');

    expect(useFavoriteFoodStore.getState().favoriteFoodIds).toEqual([
      'oats',
      'missing-branded-food',
      'eggs',
    ]);
    expect(mockDb.runSync).toHaveBeenCalledWith(expect.stringContaining('app_preferences'), [
      'favoriteFoodIds',
      JSON.stringify(['oats', 'missing-branded-food', 'eggs']),
      expect.any(String),
    ]);
  });
});
