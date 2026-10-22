import React from 'react';

import type { BurnEntry } from '@/types';
import { getBurnDisplayDetails } from '@/utils/tdeeOffset';

import { ExerciseModals } from '../ExerciseModals';

function collectText(node: unknown): string[] {
  if (typeof node === 'string' || typeof node === 'number') return [String(node)];
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) return node.flatMap(collectText);
    return [];
  }

  return collectText((node.props as { children?: unknown }).children);
}

function exerciseDetailsName(node: unknown): string | null {
  if (!React.isValidElement(node)) {
    if (Array.isArray(node)) {
      for (const child of node) {
        const name = exerciseDetailsName(child);
        if (name) return name;
      }
    }
    return null;
  }

  const props = node.props as { children?: unknown; name?: string; testID?: string };
  if (props.testID === 'exercise-details-name') return props.name ?? null;
  return exerciseDetailsName(props.children);
}

function renderExerciseDetails(
  entry: BurnEntry,
  maintenanceCalories: number | null = null,
  targetExclusionNote: string | null = null,
  calculationTime = new Date('2026-08-26T00:01:00')
) {
  const screen = ExerciseModals({
    applyExercisePreset: jest.fn(),
    closeExerciseModal: jest.fn(),
    editingBurnEntry: null,
    exerciseDetailsBreakdownMaxHeight: 400,
    exerciseForm: { name: '', durationMinutes: '30', calories: '', presetId: null },
    handleAddExercise: jest.fn(),
    selectedBurnDetails: {
      entry,
      details: getBurnDisplayDetails(entry, maintenanceCalories, 'imperial', calculationTime),
    },
    targetExclusionNote,
    setExerciseForm: jest.fn(),
    setSelectedBurnDetails: jest.fn(),
    showExerciseModal: false,
    units: 'imperial',
    updateExerciseDuration: jest.fn(),
  });

  return React.Children.toArray(screen.props.children)[1];
}

describe('ExerciseModals', () => {
  it('snapshots unified Health Connect exercise details', () => {
    const entry: BurnEntry = {
      id: 'health-fitbit-via-health-connect-2026-08-25',
      name: 'Health Connect active calories',
      date: '2026-08-25',
      durationMinutes: 45,
      caloriesBurned: 320,
      createdAt: '2026-08-25T08:00:00.000Z',
      sourceType: 'synced_active_calories',
      syncedAt: '2026-08-25T08:00:00.000Z',
      sourceName: 'Fitbit via Health Connect',
    };
    const detailsModal = renderExerciseDetails(entry);

    expect({ name: exerciseDetailsName(detailsModal), contents: collectText(detailsModal) })
      .toMatchInlineSnapshot(`
      {
        "contents": [
          "Health Connect · Active calories",
          "Entry date",
          "2026-08-25",
          "Type",
          "Active calories",
          "Calories burned",
          "320 kcal",
          "Duration",
          "45 min",
          "Source",
          "Fitbit via Health Connect",
          "Done",
        ],
        "name": "Health Connect active calories",
      }
    `);
  });

  it.each([
    ['Health Connect', 'Fitbit via Health Connect'],
    ['Apple Health', 'Fitness App via Apple Health'],
  ])('displays a negative %s exercise offset', (provider, sourceName) => {
    const entry: BurnEntry = {
      id: 'health-negative-2026-08-25',
      name: provider + ' active calories',
      date: '2026-08-25',
      durationMinutes: 45,
      caloriesBurned: -320,
      createdAt: '2026-08-25T08:00:00.000Z',
      sourceType: 'synced_active_calories',
      sourceName,
    };

    expect(collectText(renderExerciseDetails(entry))).toEqual(
      expect.arrayContaining([provider + ' · Active calories', '-320 kcal'])
    );
  });

  it('shows the finalized TDEE calculation for prior-day synced-total entries', () => {
    const entry: BurnEntry = {
      id: 'health-google-fit-2026-08-25',
      name: 'Google Fit TDEE offset',
      date: '2026-08-25',
      durationMinutes: 0,
      caloriesBurned: 2600,
      createdAt: '2026-08-25T12:00:00.000Z',
      sourceType: 'synced_total_calories',
      syncedAt: '2026-08-25T12:00:00.000Z',
      sourceName: 'Google Fit',
    };
    const detailsModal = renderExerciseDetails(entry, 2400);

    expect({ name: exerciseDetailsName(detailsModal), contents: collectText(detailsModal) })
      .toMatchInlineSnapshot(`
      {
        "contents": [
          "Health Connect · Target offset calculation",
          "Source",
          "Google Fit",
          "Type",
          "Total calories",
          "Duration",
          "Not provided",
          "Synced total burn",
          "2600 kcal",
          "End-of-day goal-excluded target",
          "2400 kcal",
          "Calculation date",
          "2026-08-25",
          "Source sync time",
          "Aug 25, 2026, 12:00 PM",
          "Calories relative to goal-excluded target",
          "200 kcal",
          "Displayed offset",
          "200 kcal",
          "2600 kcal synced total - 2400 kcal interpolated goal-excluded target = 200 kcal offset.",
          "Done",
        ],
        "name": "Google Fit TDEE offset",
      }
    `);
  });

  it('keeps the sync-time label and interpolated value for the current day', () => {
    const entry: BurnEntry = {
      id: 'health-current-day',
      name: 'Google Fit TDEE offset',
      date: '2026-08-25',
      durationMinutes: 0,
      caloriesBurned: 2600,
      createdAt: '2026-08-25T12:00:00.000Z',
      sourceType: 'synced_total_calories',
      syncedAt: '2026-08-25T12:00:00.000Z',
      sourceName: 'Google Fit',
    };
    const contents = collectText(
      renderExerciseDetails(entry, 2400, null, new Date('2026-08-25T23:00:00'))
    );

    expect(contents).toEqual(
      expect.arrayContaining(['Goal-excluded target to sync time', '1200 kcal', '1400 kcal'])
    );
    expect(contents).not.toContain('End-of-day goal-excluded target');
  });
});

it('preserves recorded kcal while marking the details as excluded', () => {
  const entry: BurnEntry = {
    id: 'excluded',
    name: 'Apple Health exercise',
    date: '2026-08-25',
    durationMinutes: 30,
    caloriesBurned: 320,
    createdAt: '2026-08-25T12:00:00Z',
    sourceType: 'synced_active_calories',
    sourceName: 'Apple Health',
  };
  expect(collectText(renderExerciseDetails(entry, null, 'Does not count toward target'))).toEqual(
    expect.arrayContaining(['320 kcal', 'Does not count toward target'])
  );
  expect(collectText(renderExerciseDetails(entry))).not.toContain('Does not count toward target');
});
