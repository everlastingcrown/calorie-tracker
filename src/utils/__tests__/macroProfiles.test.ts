import {
  adjustUnlockedMacros,
  approachForTarget,
  bodyweightInputsForTarget,
  caloriesFromMacroGrams,
  macroGramsFromBodyweight,
  macroGramsFromCalories,
  macroGramsFromSplit,
  macroGramsToBodyweightInputs,
  macroInputsForTarget,
  macroSplitForProfile,
  percentageInputsForTarget,
  percentagesFromMacroGrams,
  profileForTarget,
} from '../macroProfiles';

describe('bodyweight macro calorie adjustment', () => {
  const macros = { protein: '180', carbs: '240', fat: '80' }; // 2400 kcal
  const defaults = { protein: true, carbs: false, fat: true };

  it('uses unlocked carbs to absorb a calorie change', () => {
    expect(adjustUnlockedMacros(macros, 2600, defaults)).toEqual({
      macros: { protein: '180', carbs: '290', fat: '80' },
      error: null,
      warning: null,
    });
  });

  it('splits the change by energy across unlocked macros', () => {
    const result = adjustUnlockedMacros(macros, 2760, { ...defaults, protein: false });
    expect(result.error).toBeNull();
    expect(
      Number(result.macros.protein) * 4 + Number(result.macros.carbs) * 4 + 80 * 9
    ).toBeCloseTo(2760, 1);
    expect(result.macros.fat).toBe('80');
  });

  it('blocks negative macros and warns for an all-locked mismatch', () => {
    expect(adjustUnlockedMacros(macros, 1000, defaults).error).toMatch(/negative/);
    const locked = adjustUnlockedMacros(macros, 2600, { protein: true, carbs: true, fat: true });
    expect(locked.error).toBeNull();
    expect(locked.warning).toMatch(/Saved macros will not match target calories/);
  });
});

describe('macro profiles', () => {
  it('uses the fixed standard 30/40/30 split', () => {
    expect(macroGramsFromCalories('2000', 'standard')).toEqual({
      protein: '150',
      carbs: '200',
      fat: '66.67',
    });
    expect(macroSplitForProfile('standard', { protein: '', carbs: '', fat: '' })).toEqual({
      protein: 30,
      carbs: 40,
      fat: 30,
    });
  });

  it.each([
    ['high_protein', { protein: '200', carbs: '150', fat: '66.67' }],
    ['high_carb', { protein: '100', carbs: '250', fat: '66.67' }],
    ['low_carb', { protein: '175', carbs: '100', fat: '100' }],
    ['low_fat', { protein: '125', carbs: '300', fat: '33.33' }],
    ['keto', { protein: '125', carbs: '50', fat: '144.44' }],
  ] as const)('derives grams for %s', (profile, expected) => {
    expect(macroGramsFromCalories('2000', profile)).toEqual(expected);
    expect(caloriesFromMacroGrams(macroGramsFromCalories('2000', profile))).toBe('2000');
  });
  it.each([
    ['standard', { protein: '180', carbs: '240', fat: '80' }],
    ['high_protein', { protein: '200', carbs: '240', fat: '72' }],
    ['high_carb', { protein: '136', carbs: '520', fat: '72' }],
    ['low_carb', { protein: '160', carbs: '120', fat: '112' }],
    ['low_fat', { protein: '160', carbs: '400', fat: '52' }],
    ['keto', { protein: '128', carbs: '35', fat: '152' }],
  ] as const)('derives absolute grams for the %s bodyweight preset', (profile, expected) => {
    expect(macroGramsFromBodyweight('80', profile)).toEqual(expected);
  });

  it('converts absolute grams to g/kg when bodyweight becomes available', () => {
    expect(macroGramsToBodyweightInputs({ protein: '160', carbs: '240', fat: '80' }, '80')).toEqual(
      { protein: '2', carbs: '3', fat: '1' }
    );
    expect(
      macroGramsToBodyweightInputs({ protein: '160', carbs: '240', fat: '80' }, '')
    ).toBeNull();
  });

  it('uses entered g/kg values for a custom bodyweight profile', () => {
    expect(
      macroGramsFromBodyweight('80', 'custom', {
        protein: '2',
        carbs: '3',
        fat: '1',
      })
    ).toEqual({ protein: '160', carbs: '240', fat: '80' });
  });

  it('scales custom grams from their derived split when calories change', () => {
    expect(macroGramsFromSplit('2000', { protein: 28, carbs: 42, fat: 30 })).toEqual({
      protein: '140',
      carbs: '210',
      fat: '66.67',
    });
    expect(
      caloriesFromMacroGrams(macroGramsFromSplit('2000', { protein: 28, carbs: 42, fat: 30 }))
    ).toBe('2000');
  });

  it('keeps macros blank for none and blank calories', () => {
    expect(macroGramsFromCalories('2000', 'none')).toEqual({ protein: '', carbs: '', fat: '' });
    expect(macroGramsFromCalories('', 'standard')).toEqual({ protein: '', carbs: '', fat: '' });
  });

  it('derives calories and whole percentages from custom grams', () => {
    const macros = { protein: '150', carbs: '225', fat: '70' };
    expect(caloriesFromMacroGrams(macros)).toBe('2130');
    expect(percentagesFromMacroGrams(macros)).toEqual({ protein: 28, carbs: 42, fat: 30 });
  });

  it('rounds calories from displayed decimal macro grams to the nearest kcal', () => {
    expect(caloriesFromMacroGrams({ protein: '160.1', carbs: '320.2', fat: '64.3' })).toBe('2500');
  });

  it('defaults legacy empty targets to standard and legacy gram targets to custom', () => {
    const base = {
      id: 'target',
      calories: 2000,
      proteinG: null,
      carbsG: null,
      fatG: null,
      effectiveFrom: '2026-09-21',
    };
    expect(profileForTarget(base)).toBe('standard');
    expect(macroInputsForTarget(base, '2000')).toEqual({
      protein: '150',
      carbs: '200',
      fat: '66.67',
    });
    expect(profileForTarget({ ...base, proteinG: 150 })).toBe('custom');
    const percentageTarget = {
      ...base,
      macroTargetMode: 'percentage' as const,
      proteinPercent: 40,
      carbsPercent: 30,
      fatPercent: 30,
    };
    expect(profileForTarget(percentageTarget)).toBe('custom');
    expect(macroInputsForTarget(percentageTarget, '8368')).toEqual({
      protein: '200',
      carbs: '150',
      fat: '66.67',
    });
  });

  it('defaults new targets to grams with the standard profile', () => {
    expect(approachForTarget(null)).toBe('grams');
    expect(profileForTarget(null)).toBe('standard');
    expect(macroInputsForTarget(null, '2000')).toEqual({
      protein: '150',
      carbs: '200',
      fat: '66.67',
    });
  });

  it('defaults legacy targets to percentage and restores custom bodyweight inputs', () => {
    expect(
      approachForTarget({
        id: 'legacy-target',
        calories: 1800,
        proteinG: null,
        carbsG: null,
        fatG: null,
        effectiveFrom: '2026-09-21',
      })
    ).toBe('percentage');
    expect(
      approachForTarget({
        id: 'none-target',
        calories: 2000,
        macroProfile: 'none',
        proteinG: null,
        carbsG: null,
        fatG: null,
        effectiveFrom: '2026-09-21',
      })
    ).toBe('none');
    expect(
      approachForTarget({
        id: 'grams-target',
        calories: 2000,
        macroApproach: 'grams',
        macroProfile: 'custom',
        proteinG: 150,
        carbsG: 200,
        fatG: 67,
        effectiveFrom: '2026-09-21',
      })
    ).toBe('grams');
    const target = {
      id: 'bodyweight-target',
      calories: 2000,
      macroApproach: 'bodyweight' as const,
      bodyWeightKg: 80,
      macroProfile: 'custom' as const,
      proteinGPerKg: 2.225,
      carbsGPerKg: 3.125,
      fatGPerKg: 0.875,
      proteinG: 178,
      carbsG: 250,
      fatG: 70,
      effectiveFrom: '2026-09-21',
    };

    expect(approachForTarget(target)).toBe('bodyweight');
    expect(bodyweightInputsForTarget(target)).toEqual({
      protein: '2.225',
      carbs: '3.125',
      fat: '0.875',
    });
  });

  it('restores percentage inputs from stored percentages', () => {
    expect(
      percentageInputsForTarget({
        id: 'percentage-target',
        calories: 2000,
        macroApproach: 'percentage',
        macroTargetMode: 'percentage',
        macroProfile: 'custom',
        proteinG: 150,
        carbsG: 200,
        fatG: 67,
        proteinPercent: 30,
        carbsPercent: 40,
        fatPercent: 30,
        effectiveFrom: '2026-09-21',
      })
    ).toEqual({ protein: '30', carbs: '40', fat: '30' });
  });
});
