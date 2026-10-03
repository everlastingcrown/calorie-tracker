import React, { useState } from 'react';
import { render, fireEvent } from '@testing-library/react-native';
import { FoodLogFields } from '../FoodLogFields';
import { resolveFoodLogServing } from '@/utils/foodLogServing';
import type { Food, ServingUnit, DiaryEntry } from '@/types';

const food: Food = {
  id: 'bar',
  name: 'Bar',
  caloriesPer100g: 400,
  proteinPer100g: 20,
  carbsPer100g: 40,
  fatPer100g: 12,
  servingSizeG: 45,
  servingQuantity: 1,
  servingUnit: 'serving',
  servingDescription: '1 bar (45 g)',
  servingWeightsG: { serving: 45 },
  barcode: null,
  source: 'user',
  createdAt: '',
};

function Form({ onSubmit, sample = food }: { onSubmit: jest.Mock; sample?: Food }) {
  const [quantity, setQuantity] = useState('2');
  const [unit, setUnit] = useState<ServingUnit>('serving');
  const [optionKey, setOptionKey] = useState('serving');
  const [gramsPerUnit, setGramsPerUnit] = useState<number | null>(null);
  const [mealType, setMealType] = useState<DiaryEntry['mealType']>('breakfast');
  return (
    <FoodLogFields
      food={sample}
      quantity={quantity}
      unit={unit}
      optionKey={optionKey}
      gramsPerUnit={gramsPerUnit}
      mealType={mealType}
      units="imperial"
      onQuantityChange={setQuantity}
      onOptionChange={(option, value) => {
        setUnit(option.unit);
        setOptionKey(option.key);
        setGramsPerUnit(option.gramsPerUnit ?? null);
        setQuantity(value);
      }}
      onMealTypeChange={setMealType}
      onSubmit={() =>
        onSubmit(resolveFoodLogServing(sample, quantity, unit, gramsPerUnit), mealType)
      }
      quantityLabel="Quantity"
      unitLabel="Unit"
      nutritionTestID="nutrition"
    />
  );
}

it('uses the same serving for the macro preview, unit conversion and submission', () => {
  const onSubmit = jest.fn();
  const screen = render(<Form onSubmit={onSubmit} />);
  expect(screen.getByText('360 kcal')).toBeTruthy();
  expect(screen.getByText('P 18g · C 36g · F 10.8g')).toBeTruthy();
  fireEvent.press(screen.getByLabelText(/^Unit g,/));
  expect(screen.getByLabelText('Quantity').props.value).toBe('90');
  fireEvent.press(screen.getByLabelText(/^Unit serving,/));
  expect(screen.getByLabelText('Quantity').props.value).toBe('2');
  fireEvent.press(screen.getByLabelText('Dinner'));
  fireEvent(screen.getByLabelText('Quantity'), 'submitEditing');
  expect(onSubmit).toHaveBeenCalledWith({ servingQuantity: 2, quantityG: 90 }, 'dinner');
  fireEvent.changeText(screen.getByLabelText('Quantity'), 'Infinity');
  expect(screen.queryByTestId('nutrition')).toBeNull();
});

it.each([
  ['single macro', { ...food, proteinPer100g: 0, carbsPer100g: 100, fatPer100g: 0 }],
  ['unknown macros', { ...food, proteinPer100g: null, carbsPer100g: null, fatPer100g: null }],
])('shows canonical nutrition for %s foods', (_name, sample) => {
  const screen = render(<Form sample={sample} onSubmit={jest.fn()} />);
  expect(screen.getByText('360 kcal')).toBeTruthy();
  expect(screen.getByText('Protein · Carbs · Fat')).toBeTruthy();
});

it.each(['', '0', '-1', 'Infinity', '2abc', 'NaN'])('rejects invalid serving %j', (input) => {
  expect(resolveFoodLogServing(food, input, 'g')).toBeNull();
});

it('uses source-specific serving weights and rejects invalid weights', () => {
  expect(resolveFoodLogServing(food, '2.5', 'serving', 20)).toEqual({
    servingQuantity: 2.5,
    quantityG: 50,
  });
  expect(resolveFoodLogServing(food, '2', 'serving', Infinity)).toBeNull();
});

it('keeps quantities distinct for source servings that share a unit and converts their actual weight', () => {
  const sample: Food = {
    ...food,
    source: 'branded_database',
    servingSizes: [
      { grams: 14, quantity: 1, unit: 'bar', description: 'mini bar', quality: 'high' },
      { grams: 45, quantity: 1, unit: 'bar', description: 'regular bar', quality: 'high' },
    ],
  };
  const screen = render(<Form sample={sample} onSubmit={jest.fn()} />);
  fireEvent.press(screen.getByLabelText(/^Unit mini bar,/));
  fireEvent.changeText(screen.getByLabelText('Quantity'), '2.5');
  fireEvent.press(screen.getByLabelText(/^Unit g,/));
  expect(screen.getByLabelText('Quantity').props.value).toBe('35');
  fireEvent.press(screen.getByLabelText(/^Unit regular bar,/));
  expect(screen.getByLabelText('Quantity').props.value).toBe('1');
  fireEvent.press(screen.getByLabelText(/^Unit mini bar,/));
  expect(screen.getByLabelText('Quantity').props.value).toBe('2.5');
  fireEvent.press(screen.getByLabelText(/^Unit mini bar,/));
  expect(screen.getByLabelText('Quantity').props.value).toBe('2.5');
  expect(screen.getByText('140 kcal')).toBeTruthy();
});
