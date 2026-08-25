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
    const screen = ExerciseModals({
      applyExercisePreset: jest.fn(),
      closeExerciseModal: jest.fn(),
      editingBurnEntry: null,
      exerciseDetailsBreakdownMaxHeight: 400,
      exerciseForm: { name: '', durationMinutes: '30', calories: '', presetId: null },
      handleAddExercise: jest.fn(),
      selectedBurnDetails: { entry, details: getBurnDisplayDetails(entry, null) },
      setExerciseForm: jest.fn(),
      setSelectedBurnDetails: jest.fn(),
      showExerciseModal: false,
      units: 'imperial',
      updateExerciseDuration: jest.fn(),
    });
    const detailsModal = React.Children.toArray(screen.props.children)[1];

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
});
