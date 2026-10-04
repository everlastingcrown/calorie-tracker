import {
  calculateBmr,
  canApplyCalculatedCalories,
  calculateGoalTargetCalories,
  calculateSafeGoalTargetCalories,
  calorieTargetMeasurementCopy,
  calculateTargetCalories,
  ACTIVITY_MULTIPLIERS,
  CALORIE_TARGET_GUARDRAILS,
  clampTargetCalculatorWeightKg,
  getCalorieTargetBarSegments,
  getCalorieTargetProgress,
  getExerciseAdjustedCalorieTargetProgress,
  getMaximumWeightChangeRateKgPerWeek,
  isCalorieTargetInRange,
  getWeeklyAverageCalories,
  summarizeDiaryWeek,
  inchesToCm,
  poundsToKg,
} from '../calorieTargets';

describe('calorie target utilities', () => {
  it('formats calculator limits in the selected body measurement system', () => {
    expect(calorieTargetMeasurementCopy('metric', 'lose')).toEqual({
      anthropometricRange: 'a weight from 30 to 300 kg and a height from 91.44 to 274.32 cm',
      gradualRateLimit: '0.91 kg',
      adjustmentEstimate: '7,700 kcal/kg',
    });
    expect(calorieTargetMeasurementCopy('imperial', 'gain')).toEqual({
      anthropometricRange:
        'a weight from 66.14 to 661.39 lb and a height from 3 ft 0 in to 9 ft 0 in',
      gradualRateLimit: '1 lb',
      adjustmentEstimate: '3,500 kcal/lb',
    });
  });
  it('accepts only finite daily targets within the reviewed range', () => {
    expect(isCalorieTargetInRange(1000)).toBe(true);
    expect(isCalorieTargetInRange(10000)).toBe(true);
    expect(isCalorieTargetInRange(999)).toBe(false);
    expect(isCalorieTargetInRange(10001)).toBe(false);
    expect(isCalorieTargetInRange(Number.NaN)).toBe(false);
    expect(isCalorieTargetInRange(Number.POSITIVE_INFINITY)).toBe(false);
  });

  it('uses reviewed activity factors with an explicit no-adjustment option', () => {
    expect(ACTIVITY_MULTIPLIERS).toEqual({
      none: 1,
      light: 1.375,
      moderate: 1.55,
      active: 1.725,
      very_active: 1.9,
    });
  });

  it('uses static loss and gain caps independent of body weight', () => {
    expect(getMaximumWeightChangeRateKgPerWeek('lose')).toBeCloseTo((1000 * 7) / 7700);
    expect(getMaximumWeightChangeRateKgPerWeek('gain')).toBeCloseTo((500 * 7) / 7700);
  });

  it('clamps outlier weights to the supported 30–300 kg range', () => {
    expect(clampTargetCalculatorWeightKg(20)).toBe(30);
    expect(clampTargetCalculatorWeightKg(80)).toBe(80);
    expect(clampTargetCalculatorWeightKg(400)).toBe(300);
  });

  describe('getCalorieTargetBarSegments', () => {
    it('uses a muted remainder when intake is below the effective target', () => {
      expect(getCalorieTargetBarSegments(450, 600)).toEqual({
        withinTarget: 0.75,
        underTarget: 0.25,
        overTarget: 0,
      });
    });

    it('keeps excess intake visible beyond the target region', () => {
      expect(getCalorieTargetBarSegments(750, 600)).toEqual({
        withinTarget: 0.8,
        underTarget: 0,
        overTarget: 0.2,
      });
    });

    it('clamps invalid inputs to a safe empty target bar', () => {
      expect(getCalorieTargetBarSegments(-10, 0)).toEqual({
        withinTarget: 0,
        underTarget: 1,
        overTarget: 0,
      });
    });
  });

  describe('getCalorieTargetProgress', () => {
    it('marks progress below 80% as on track', () => {
      expect(getCalorieTargetProgress(1200, 2000)).toMatchObject({
        status: 'on_track',
        remaining: 800,
        percent: 60,
      });
    });

    it('marks progress from 80% through target as approaching', () => {
      expect(getCalorieTargetProgress(1600, 2000)).toMatchObject({
        status: 'approaching',
        remaining: 400,
        percent: 80,
      });
      expect(getCalorieTargetProgress(2000, 2000)).toMatchObject({
        status: 'approaching',
        remaining: 0,
        percent: 100,
      });
    });

    it('marks progress above target as over', () => {
      expect(getCalorieTargetProgress(2100, 2000)).toMatchObject({
        status: 'over',
        remaining: -100,
        percent: 105,
      });
    });
  });

  describe('getExerciseAdjustedCalorieTargetProgress', () => {
    it('adds exercise to remaining budget without changing the base target', () => {
      expect(getExerciseAdjustedCalorieTargetProgress(450, 500, 100)).toMatchObject({
        status: 'on_track',
        target: 500,
        exerciseAdjustment: 100,
        adjustedBudget: 600,
        remaining: 150,
        over: 0,
        percent: 75,
      });
    });

    it('floors remaining at zero when intake exceeds the exercise-adjusted budget', () => {
      expect(getExerciseAdjustedCalorieTargetProgress(700, 500, 100)).toMatchObject({
        status: 'over',
        target: 500,
        adjustedBudget: 600,
        remaining: 0,
        over: 100,
        percent: 117,
      });
    });

    it('can disable positive exercise adjustments', () => {
      expect(getExerciseAdjustedCalorieTargetProgress(400, 500, 100, true, false)).toMatchObject({
        exerciseAdjustment: 0,
        adjustedBudget: 500,
        remaining: 100,
      });
    });

    it('can disable negative exercise adjustments', () => {
      expect(getExerciseAdjustedCalorieTargetProgress(400, 500, -50, false)).toMatchObject({
        adjustedBudget: 500,
        remaining: 100,
        over: 0,
      });
    });

    it('applies enabled negative adjustments without crossing the target floor', () => {
      expect(getExerciseAdjustedCalorieTargetProgress(900, 1500, -200, true)).toMatchObject({
        exerciseAdjustment: -200,
        adjustedBudget: 1300,
        remaining: 400,
      });
      expect(getExerciseAdjustedCalorieTargetProgress(900, 1200, -500, true)).toMatchObject({
        exerciseAdjustment: -200,
        adjustedBudget: CALORIE_TARGET_GUARDRAILS.minimumTargetCalories,
        remaining: 100,
      });
      expect(getExerciseAdjustedCalorieTargetProgress(900, 5000, -4000, true)).toMatchObject({
        exerciseAdjustment: -CALORIE_TARGET_GUARDRAILS.maximumDailyDeficit,
        adjustedBudget: 4000,
      });
    });

    it('lets a synced total match actual burn below the calculator floor', () => {
      expect(
        getExerciseAdjustedCalorieTargetProgress(0, 2100, -1300, true, true, true)
      ).toMatchObject({
        exerciseAdjustment: -1300,
        adjustedBudget: 800,
      });
      expect(getExerciseAdjustedCalorieTargetProgress(0, 2100, -1300)).toMatchObject({
        adjustedBudget: 1100,
      });
    });
  });

  describe('getWeeklyAverageCalories', () => {
    it('averages daily totals', () => {
      expect(getWeeklyAverageCalories([1200, 1400, 1600, 1800])).toBe(1500);
    });

    it('returns zero when there are no daily totals', () => {
      expect(getWeeklyAverageCalories([])).toBe(0);
    });
  });

  describe('summarizeDiaryWeek', () => {
    it('excludes empty days and averages each logged day against its actual target', () => {
      const summary = summarizeDiaryWeek([
        {
          date: '2026-04-06',
          consumedCalories: 1800,
          hasFoodEntries: true,
          baseTargetCalories: 2000,
          exerciseCalories: 300,
        },
        {
          date: '2026-04-07',
          consumedCalories: 0,
          hasFoodEntries: false,
          baseTargetCalories: 2000,
          exerciseCalories: 0,
        },
        {
          date: '2026-04-08',
          consumedCalories: 2200,
          hasFoodEntries: true,
          baseTargetCalories: 2100,
          exerciseCalories: 100,
        },
      ]);

      expect(summary.averageCalories).toBe(2000);
      expect(summary.averageTargetDelta).toBe(-250);
      expect(summary.days.map((day) => day.actualTargetCalories)).toEqual([2300, 2000, 2200]);
    });

    it('uses the per-entry filtered exercise adjustment without suppressing it again', () => {
      const day = {
        date: '2026-04-06',
        consumedCalories: 1100,
        hasFoodEntries: true,
        baseTargetCalories: 1500,
        exerciseCalories: -200,
      };

      expect(summarizeDiaryWeek([day]).days[0].actualTargetCalories).toBe(1300);
      expect(
        summarizeDiaryWeek([{ ...day, exerciseCalories: 0 }]).days[0].actualTargetCalories
      ).toBe(1500);
    });

    it('returns an unavailable summary for an all-empty week', () => {
      expect(
        summarizeDiaryWeek([
          {
            date: '2026-04-06',
            consumedCalories: 0,
            hasFoodEntries: false,
            baseTargetCalories: 2000,
            exerciseCalories: 250,
          },
        ])
      ).toMatchObject({ averageCalories: null, averageTargetDelta: null });
    });
  });

  describe('target calorie calculator', () => {
    it('keeps None equal to BMR and strictly increases targets across activity levels', () => {
      const levels = ['none', 'light', 'moderate', 'active', 'very_active'] as const;
      const results = levels.map((activity) =>
        calculateTargetCalories({
          weightKg: 80,
          heightCm: 180,
          age: 35,
          sex: 'male',
          activity,
          targetWeightKg: 80,
          rateKgPerWeek: 0,
        })
      );

      expect(results[0].targetCalories).toBe(results[0].bmr);
      results.forEach((result, index) => {
        expect(result.targetCalories).toBe(result.tdee);
        if (index > 0)
          expect(result.targetCalories).toBeGreaterThan(results[index - 1].targetCalories);
      });
    });

    it('calculates BMR with the Mifflin-St Jeor formula', () => {
      expect(Math.round(calculateBmr({ weightKg: 80, heightCm: 180, age: 35, sex: 'male' }))).toBe(
        1755
      );
      expect(
        Math.round(calculateBmr({ weightKg: 65, heightCm: 165, age: 35, sex: 'female' }))
      ).toBe(1345);
    });

    it('subtracts a daily deficit when the target weight is lower', () => {
      expect(
        calculateTargetCalories({
          weightKg: 80,
          heightCm: 180,
          age: 35,
          sex: 'male',
          activity: 'moderate',
          targetWeightKg: 75,
          rateKgPerWeek: 0.5,
        })
      ).toEqual({
        bmr: 1755,
        tdee: 2720,
        dailyAdjustment: -550,
        targetCalories: 2170,
        direction: 'lose',
      });
    });

    it('adds a daily surplus when the target weight is higher', () => {
      expect(
        calculateTargetCalories({
          weightKg: 60,
          heightCm: 170,
          age: 28,
          sex: 'female',
          activity: 'light',
          targetWeightKg: 65,
          rateKgPerWeek: 0.25,
        }).dailyAdjustment
      ).toBe(275);
    });

    it.each([20, 150, 400])(
      'keeps clamped %i kg loss and gain results within the static daily bounds',
      (enteredWeightKg) => {
        const weightKg = clampTargetCalculatorWeightKg(enteredWeightKg);
        const base = {
          weightKg,
          heightCm: 180,
          age: 35,
          sex: 'male' as const,
          activity: 'moderate' as const,
          rateKgPerWeek: 10,
        };

        expect(
          calculateTargetCalories({ ...base, targetWeightKg: weightKg - 1 }).dailyAdjustment
        ).toBe(-CALORIE_TARGET_GUARDRAILS.maximumDailyDeficit);
        expect(
          calculateTargetCalories({ ...base, targetWeightKg: weightKg + 1 }).dailyAdjustment
        ).toBe(CALORIE_TARGET_GUARDRAILS.maximumDailySurplus);
      }
    );

    it('preserves selected rates below the static daily bounds', () => {
      const base = {
        weightKg: 150,
        heightCm: 180,
        age: 35,
        sex: 'male' as const,
        activity: 'moderate' as const,
      };

      expect(
        calculateTargetCalories({ ...base, targetWeightKg: 149, rateKgPerWeek: 0.5 })
          .dailyAdjustment
      ).toBe(-550);
      expect(
        calculateTargetCalories({ ...base, targetWeightKg: 151, rateKgPerWeek: 0.25 })
          .dailyAdjustment
      ).toBe(275);
    });

    it('supports imperial input conversions', () => {
      expect(Math.round(poundsToKg(180))).toBe(82);
      expect(inchesToCm(70)).toBe(177.8);
    });

    it('suggests maintain, lose, and gain targets from the shared calculator', () => {
      const input = {
        weightKg: 80,
        heightCm: 180,
        age: 35,
        sex: 'male' as const,
        activity: 'moderate' as const,
      };

      expect(calculateGoalTargetCalories({ ...input, goal: 'maintain' })).toMatchObject({
        tdee: 2720,
        dailyAdjustment: 0,
        targetCalories: 2720,
      });
      expect(calculateGoalTargetCalories({ ...input, goal: 'lose' }).targetCalories).toBe(2170);
      expect(calculateGoalTargetCalories({ ...input, goal: 'gain' }).targetCalories).toBe(3220);
      expect(
        calculateGoalTargetCalories({ ...input, goal: 'lose', rateKgPerWeek: 0.25 }).targetCalories
      ).toBe(2445);
    });

    it.each([
      [18, null],
      [19, null],
      [78, null],
      [79, 'age_out_of_range'],
      [100, 'age_out_of_range'],
    ] as const)('applies the documented age policy at age %i', (age, expectedError) => {
      expect(
        calculateSafeGoalTargetCalories({
          weightKg: 80,
          heightCm: 180,
          age,
          sex: 'male',
          activity: 'moderate',
          goal: 'maintain',
        }).error
      ).toBe(expectedError);
    });

    it('continues to reject inputs under age 18', () => {
      expect(
        calculateSafeGoalTargetCalories({
          weightKg: 80,
          heightCm: 180,
          age: 17,
          sex: 'male',
          activity: 'moderate',
          goal: 'maintain',
        }).error
      ).toBe('age_out_of_range');
    });

    it('enforces inclusive anthropometric bounds', () => {
      const base = {
        age: 35,
        sex: 'male' as const,
        activity: 'light' as const,
        goal: 'maintain' as const,
      };

      expect(
        calculateSafeGoalTargetCalories({ ...base, weightKg: 30, heightCm: 180 }).error
      ).toBeNull();
      expect(
        calculateSafeGoalTargetCalories({ ...base, weightKg: 300, heightCm: 180 }).error
      ).toBeNull();
      expect(
        calculateSafeGoalTargetCalories({ ...base, weightKg: 80, heightCm: 91.44 }).error
      ).toBeNull();
      expect(
        calculateSafeGoalTargetCalories({ ...base, weightKg: 80, heightCm: 274.32 }).error
      ).toBeNull();

      for (const input of [
        { weightKg: 20, heightCm: 180 },
        { weightKg: 400, heightCm: 180 },
        { weightKg: 80, heightCm: 91.43 },
        { weightKg: 80, heightCm: 274.33 },
        { weightKg: Number.MAX_VALUE, heightCm: 180 },
      ]) {
        expect(calculateSafeGoalTargetCalories({ ...base, ...input })).toEqual({
          result: null,
          error: 'anthropometric_out_of_range',
        });
      }
    });

    it('returns no applicable target when an intermediate calculation overflows', () => {
      const originalMultiplier = ACTIVITY_MULTIPLIERS.moderate;
      ACTIVITY_MULTIPLIERS.moderate = Number.MAX_VALUE;
      try {
        expect(
          calculateSafeGoalTargetCalories({
            weightKg: 300,
            heightCm: 274.32,
            age: 35,
            sex: 'male',
            activity: 'moderate',
            goal: 'maintain',
          })
        ).toEqual({ result: null, error: 'calculation_out_of_range' });
      } finally {
        ACTIVITY_MULTIPLIERS.moderate = originalMultiplier;
      }
    });

    it('returns no weight-loss target below the adult healthy-BMI threshold', () => {
      expect(
        calculateSafeGoalTargetCalories({
          weightKg: 45,
          heightCm: 170,
          age: 35,
          sex: 'female',
          activity: 'moderate',
          goal: 'lose',
          rateKgPerWeek: 0.25,
        })
      ).toEqual({ result: null, error: 'weight_loss_below_healthy_bmi' });
    });

    it('rejects weekly rates above the lose and gain limits', () => {
      const input = {
        weightKg: 80,
        heightCm: 180,
        age: 35,
        sex: 'male' as const,
        activity: 'moderate' as const,
      };

      expect(
        calculateSafeGoalTargetCalories({
          ...input,
          goal: 'lose',
          rateKgPerWeek: CALORIE_TARGET_GUARDRAILS.maximumLossRateKgPerWeek + 0.01,
        }).error
      ).toBe('rate_out_of_range');
      expect(
        calculateSafeGoalTargetCalories({
          ...input,
          goal: 'gain',
          rateKgPerWeek: CALORIE_TARGET_GUARDRAILS.maximumGainRateKgPerWeek + 0.01,
        }).error
      ).toBe('rate_out_of_range');
    });

    it('returns no result when an estimate exceeds the calorie ceiling', () => {
      const originalMultiplier = ACTIVITY_MULTIPLIERS.very_active;
      ACTIVITY_MULTIPLIERS.very_active = 3;
      try {
        expect(
          calculateSafeGoalTargetCalories({
            weightKg: 300,
            heightCm: 274.32,
            age: 18,
            sex: 'male',
            activity: 'very_active',
            goal: 'gain',
            rateKgPerWeek: CALORIE_TARGET_GUARDRAILS.maximumGainRateKgPerWeek,
          })
        ).toEqual({ result: null, error: 'target_above_maximum', rejectedCalories: 14389 });
      } finally {
        ACTIVITY_MULTIPLIERS.very_active = originalMultiplier;
      }
    });

    it('returns no result when an extreme deficit falls below the calorie floor', () => {
      expect(
        calculateSafeGoalTargetCalories({
          weightKg: 40,
          heightCm: 140,
          age: 78,
          sex: 'female',
          activity: 'light',
          goal: 'lose',
          rateKgPerWeek: CALORIE_TARGET_GUARDRAILS.maximumLossRateKgPerWeek,
        })
      ).toEqual({ result: null, error: 'target_below_minimum', rejectedCalories: -4 });
    });

    describe('audited edge-case matrix', () => {
      it.each([
        {
          label: 'short, light adult at the minimum supported age',
          input: {
            weightKg: 40,
            heightCm: 140,
            age: 18,
            sex: 'female' as const,
            activity: 'light' as const,
            goal: 'maintain' as const,
          },
          expected: { bmr: 1024, tdee: 1408, targetCalories: 1408 },
        },
        {
          label: 'tall, heavy adult',
          input: {
            weightKg: 250,
            heightCm: 220,
            age: 45,
            sex: 'male' as const,
            activity: 'light' as const,
            goal: 'maintain' as const,
          },
          expected: { bmr: 3655, tdee: 5026, targetCalories: 5026 },
        },
        {
          label: 'adult at the maximum supported age',
          input: {
            weightKg: 80,
            heightCm: 180,
            age: 78,
            sex: 'male' as const,
            activity: 'light' as const,
            goal: 'maintain' as const,
          },
          expected: { bmr: 1540, tdee: 2118, targetCalories: 2118 },
        },
        {
          label: 'very active athletic build',
          input: {
            weightKg: 95,
            heightCm: 190,
            age: 25,
            sex: 'male' as const,
            activity: 'very_active' as const,
            goal: 'maintain' as const,
          },
          expected: { bmr: 2018, tdee: 3833, targetCalories: 3833 },
        },
      ])('keeps the current estimate stable for a $label', ({ input, expected }) => {
        expect(calculateSafeGoalTargetCalories(input)).toEqual({
          result: expect.objectContaining(expected),
          error: null,
        });
      });

      it.each([
        ['missing weight', undefined],
        ['not-a-number weight', Number.NaN],
        ['infinite weight', Number.POSITIVE_INFINITY],
        ['zero weight', 0],
        ['negative weight', -1],
      ])('rejects %s', (_label, weightKg) => {
        expect(
          calculateSafeGoalTargetCalories({
            weightKg: weightKg as number,
            heightCm: 180,
            age: 35,
            sex: 'male',
            activity: 'moderate',
            goal: 'maintain',
          })
        ).toEqual({ result: null, error: 'invalid_input' });
      });

      it('produces the same result after exact metric-to-imperial conversions', () => {
        const metricResult = calculateSafeGoalTargetCalories({
          weightKg: 80,
          heightCm: 180,
          age: 35,
          sex: 'male',
          activity: 'moderate',
          goal: 'maintain',
        });
        const convertedResult = calculateSafeGoalTargetCalories({
          weightKg: poundsToKg(80 * 2.2046226218),
          heightCm: inchesToCm(180 / 2.54),
          age: 35,
          sex: 'male',
          activity: 'moderate',
          goal: 'maintain',
        });

        expect(convertedResult).toEqual(metricResult);
      });
    });
  });
});

describe('canApplyCalculatedCalories', () => {
  it.each([
    ['', '1584', true],
    ['   ', '1584', true],
    ['2000', '1584', true],
    ['1583.9', '1584', true],
    ['1584', '1584', false],
    [' 1584 ', '1584', false],
    ['01584.0', '1584', false],
    ['6627', '6627', false], // Rounded kJ input, compared in displayed units.
    ['6628', '6627', true],
    ['invalid', '1584', true],
    ['1584', null, false],
    ['', null, false],
    ['1584', '', false],
    ['1584', 'NaN', false],
    ['1584', 'Infinity', false],
    ['1584', '0', false],
    ['1584', '-1', false],
  ])('entered %j, calculated %j: enabled %j', (entered, calculated, enabled) => {
    expect(canApplyCalculatedCalories(entered, calculated)).toBe(enabled);
  });
});
