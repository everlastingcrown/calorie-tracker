import { act, renderHook } from '@testing-library/react-native';
import { useMacroTargetEditor } from '../useMacroTargetEditor';
import { preferredEnergyInputToKcal } from '@/stores/preferencesStore';

const legacyTarget = {
  id: 'legacy-target',
  calories: 2000,
  proteinG: null,
  carbsG: null,
  fatG: null,
  effectiveFrom: '2026-09-21',
};

const toKcalInput = (value: string) => String(preferredEnergyInputToKcal(Number(value), 'metric'));
const expectedMacros = { protein: '150', carbs: '200', fat: '66.67' };

it('initializes legacy targets without stored macros from kJ display calories', () => {
  const { result } = renderHook(() => useMacroTargetEditor('8368', legacyTarget, toKcalInput));

  expect(result.current.calories).toBe('8368');
  expect(result.current.macros).toEqual(expectedMacros);
  expect(result.current.macroCalories).toBe(2000);
});

it('resets legacy targets without stored macros from kJ display calories', () => {
  const { result } = renderHook(() => useMacroTargetEditor('', null, toKcalInput));

  act(() => result.current.reset('8368', legacyTarget));

  expect(result.current.calories).toBe('8368');
  expect(result.current.macros).toEqual(expectedMacros);
  expect(result.current.macroCalories).toBe(2000);
});
