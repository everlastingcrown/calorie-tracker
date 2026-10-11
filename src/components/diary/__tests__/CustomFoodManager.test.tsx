import React from 'react';
import { Alert, Platform } from 'react-native';
import { act, fireEvent, render } from '@testing-library/react-native';
import { CustomFoodManager } from '../CustomFoodManager';
import type { Food } from '@/types';

const mockReferences = jest.fn();
jest.mock('@/services/foodReferences', () => ({
  findFoodReferences: (...args: unknown[]) => mockReferences(...args),
}));
const mockFind = jest.fn();
const mockUpdate = jest.fn();
const mockRemove = jest.fn();
const mockRefresh = jest.fn();
const mockWidgetRefresh = jest.fn();
jest.mock('@/services/widget/CalorieWidget', () => ({
  refreshAndroidCalorieWidget: () => mockWidgetRefresh(),
}));
let mockUnits = 'imperial';
jest.mock('@/stores/foodStore', () => ({
  useFoodStore: () => ({
    findCustomFoods: mockFind,
    updateFood: mockUpdate,
    removeFood: mockRemove,
  }),
}));
jest.mock('@/stores/diaryStore', () => ({
  useDiaryStore: { getState: () => ({ refreshAfterExternalMutation: mockRefresh }) },
}));
jest.mock('@/stores/preferencesStore', () => ({
  usePreferencesStore: () => mockUnits,
  energyUnitLabel: (units: string) => (units === 'metric' ? 'kJ' : 'kcal'),
  preferredEnergyInputToKcal: (value: number, units: string) =>
    units === 'metric' ? value / 4.184 : value,
}));
const food: Food = {
  id: 'custom',
  name: 'Oats',
  source: 'user',
  caloriesPer100g: 200,
  proteinPer100g: 10,
  carbsPer100g: 30,
  fatPer100g: 5,
  servingSizeG: 50,
  servingQuantity: 50,
  servingUnit: 'g',
  barcode: null,
  createdAt: '2026-10-04',
};
beforeEach(() => {
  jest.clearAllMocks();
  mockUnits = 'imperial';
  mockReferences.mockReturnValue({ total: 0, items: [] });
  mockFind.mockReturnValue([food]);
  mockUpdate.mockImplementation(() => {});
  mockRemove.mockImplementation(() => {});
});
it('edits nutrition per serving, converts to the portable model and refreshes diary totals', () => {
  const screen = render(<CustomFoodManager onBack={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Edit custom food Oats'));
  expect(screen.getByLabelText('Energy per serving (kcal)').props.value).toBe('100');
  expect(screen.getByLabelText('Protein per serving (g)').props.value).toBe('5');
  fireEvent.changeText(screen.getByLabelText('Serving weight (g)'), '80');
  fireEvent.changeText(screen.getByLabelText('Energy per serving (kcal)'), '240');
  fireEvent.changeText(screen.getByLabelText('Custom food name'), 'Better Oats');
  fireEvent.press(screen.getByLabelText('Save custom food changes'));
  expect(mockUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      id: 'custom',
      name: 'Better Oats',
      caloriesPer100g: 300,
      proteinPer100g: 6.25,
      servingSizeG: 80,
      servingQuantity: 80,
      servingUnit: 'g',
      servingSizes: null,
    })
  );
  expect(mockRefresh).toHaveBeenCalledTimes(1);
  expect(mockWidgetRefresh).toHaveBeenCalledTimes(1);
});
it('converts kJ per serving and preserves named servings when weight is unchanged', () => {
  mockUnits = 'metric';
  mockFind.mockReturnValue([
    { ...food, servingQuantity: 1, servingUnit: 'serving', servingDescription: '1 bowl' },
  ]);
  const screen = render(<CustomFoodManager onBack={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Edit custom food Oats'));
  expect(screen.getByLabelText('Energy per serving (kJ)').props.value).toBe('418.4');
  fireEvent.press(screen.getByLabelText('Save custom food changes'));
  expect(mockUpdate).toHaveBeenCalledWith(
    expect.objectContaining({
      caloriesPer100g: 200,
      servingDescription: '1 bowl',
      servingQuantity: 1,
    })
  );
});
it('rejects invalid serving weights and macros and allows cancelling without writing', () => {
  const screen = render(<CustomFoodManager onBack={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Edit custom food Oats'));
  fireEvent.changeText(screen.getByLabelText('Serving weight (g)'), '0');
  fireEvent.press(screen.getByLabelText('Save custom food changes'));
  expect(mockUpdate).not.toHaveBeenCalled();
  fireEvent.changeText(screen.getByLabelText('Serving weight (g)'), '50');
  fireEvent.changeText(screen.getByLabelText('Protein per serving (g)'), '-1');
  fireEvent.press(screen.getByLabelText('Save custom food changes'));
  expect(mockUpdate).not.toHaveBeenCalled();
  fireEvent.press(screen.getByLabelText('Cancel custom food edit'));
  expect(screen.getByText('Custom foods')).toBeTruthy();
});
it.each(['android', 'ios'])(
  'requires %s confirmation and explains reference restrictions on deletion failure',
  (platform) => {
    Object.defineProperty(Platform, 'OS', { value: platform, configurable: true });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const screen = render(<CustomFoodManager onBack={jest.fn()} />);
    fireEvent.press(screen.getByLabelText('Delete custom food Oats'));
    expect(mockRemove).not.toHaveBeenCalled();
    mockRemove.mockImplementation(() => {
      throw new Error('foreign key');
    });
    const buttons = alert.mock.calls[0][2]!;
    act(() => {
      buttons.find((button) => button.text === 'Delete')!.onPress!();
    });
    expect(mockRemove).toHaveBeenCalledWith('custom');
    expect(screen.getByText(/Could not delete this food/)).toBeTruthy();
    alert.mockRestore();
  }
);

it('loads further custom foods in bounded windows and deletes after confirmation', () => {
  mockFind.mockReturnValue(
    Array.from({ length: 40 }, (_, index) => ({
      ...food,
      id: `food-${index}`,
      name: `Food ${index}`,
    }))
  );
  const screen = render(<CustomFoodManager onBack={jest.fn()} />);
  fireEvent.press(screen.getByLabelText('Show more custom foods'));
  expect(mockFind).toHaveBeenLastCalledWith(80);
  const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
  fireEvent.press(screen.getByLabelText('Delete custom food Food 0'));
  mockFind.mockReturnValue([]);
  act(() => {
    alert.mock.calls[0][2]!.find((button) => button.text === 'Delete')!.onPress!();
  });
  expect(mockRemove).toHaveBeenCalledWith('food-0');
  expect(screen.getByText(/No custom foods yet/)).toBeTruthy();
  alert.mockRestore();
});

it('recovers from a failed manager load', () => {
  mockFind.mockImplementationOnce(() => {
    throw new Error('storage');
  });
  const screen = render(<CustomFoodManager onBack={jest.fn()} />);
  expect(screen.getByText(/Could not load custom foods/)).toBeTruthy();
  fireEvent.press(screen.getByLabelText('Retry custom foods'));
  expect(screen.getByLabelText('Edit custom food Oats')).toBeTruthy();
});

it('offers the existing create flow from the empty state', () => {
  mockFind.mockReturnValue([]);
  const create = jest.fn();
  const screen = render(<CustomFoodManager onBack={jest.fn()} onCreate={create} />);
  fireEvent.press(screen.getByLabelText('Create custom food'));
  expect(create).toHaveBeenCalledTimes(1);
});
it.each(['android', 'ios'])(
  'opens blocking references and expands a bounded list on %s',
  (platform) => {
    Object.defineProperty(Platform, 'OS', { value: platform, configurable: true });
    const alert = jest.spyOn(Alert, 'alert').mockImplementation(() => {});
    const diary = {
      kind: 'diary',
      id: 'entry',
      date: '2026-10-01',
      label: '2026-10-01 · breakfast',
    };
    const meal = { kind: 'meal', id: 'meal', date: null, label: 'My bowl' };
    mockReferences.mockReturnValue({ total: 7, items: [diary, meal] });
    mockRemove.mockImplementation(() => {
      throw new Error('foreign key');
    });
    const open = jest.fn();
    const screen = render(<CustomFoodManager onBack={jest.fn()} onOpenReference={open} />);
    fireEvent.press(screen.getByLabelText('Delete custom food Oats'));
    act(() => alert.mock.calls[0][2]!.find((button) => button.text === 'Delete')!.onPress!());
    expect(screen.getByText('7 blocking references')).toBeTruthy();
    fireEvent.press(screen.getByLabelText('Open diary entry 2026-10-01 · breakfast'));
    expect(open).toHaveBeenLastCalledWith(diary);
    fireEvent.press(screen.getByLabelText('Open saved meal My bowl'));
    expect(open).toHaveBeenLastCalledWith(meal);
    fireEvent.press(screen.getByLabelText('Show more blocking references'));
    expect(mockReferences).toHaveBeenLastCalledWith('custom', 25);
    alert.mockRestore();
  }
);
