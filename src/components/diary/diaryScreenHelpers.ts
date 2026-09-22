import { Alert, type GestureResponderEvent } from 'react-native';

import { formatDatabaseErrorMessage } from '@/db/errors';
import { foodSearchServing } from '@/foodServing';
import type { UnitPreference } from '@/stores/preferencesStore';
import type { BurnEntry, Food } from '@/types';
import type { AddRadialAction } from '@/utils/addRadialMenu';
import { dateOffset } from '@/utils/date';
import { formatHealthSyncDateTime } from '@/utils/healthSyncStatus';
import type { MacroTotals } from '@/utils/nutritionBreakdown';
import type { BurnDisplayDetails } from '@/utils/tdeeOffset';
import { formatEnergy, formatEnergyPer100g } from '@/stores/preferencesStore';

import { MACRO_CONFIG } from './diaryScreenConstants';

export function generateId(): string {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export function getWebAddRadialActionFromPoint(
  pageX: number,
  pageY: number
): AddRadialAction | null {
  if (typeof document === 'undefined') return null;

  const element = document.elementFromPoint(pageX, pageY) as HTMLElement | null;
  if (element?.closest('[data-testid="add-radial-quick-add"]')) return 'quick_add';
  if (element?.closest('[data-testid="add-radial-quick-add-meal"]')) return 'quick_add_meal';
  if (element?.closest('[data-testid="add-radial-templates"]')) return 'templates';
  if (element?.closest('[data-testid="add-radial-scan"]')) return 'scan';
  if (element?.closest('[data-testid="add-radial-exercise"]')) return 'exercise';

  return null;
}

export function getGesturePagePoint(event: GestureResponderEvent) {
  const { changedTouches, pageX, pageY, touches } = event.nativeEvent;
  const touchPoint = changedTouches?.[0] ?? touches?.[0];
  const nextPageX = typeof touchPoint?.pageX === 'number' ? touchPoint.pageX : pageX;
  const nextPageY = typeof touchPoint?.pageY === 'number' ? touchPoint.pageY : pageY;

  if (typeof nextPageX !== 'number' || typeof nextPageY !== 'number') return null;

  return { pageX: nextPageX, pageY: nextPageY };
}

export function formatDateLabel(date: string, today: string): string {
  if (date === today) return 'Today';
  if (date === dateOffset(today, -1)) return 'Yesterday';

  return new Date(date + 'T00:00:00').toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function formatIsoDateTime(value: string): string {
  const parsed = new Date(value);
  if (Number.isNaN(parsed.getTime())) return value;
  return formatHealthSyncDateTime(value);
}

export function formatBurnBreakdown(
  details: BurnDisplayDetails
): { label: string; value: string }[] {
  return details.breakdown.map((item) => ({
    ...item,
    value: item.label.toLowerCase().includes('time') ? formatIsoDateTime(item.value) : item.value,
  }));
}

export function burnEntrySubtitle(entry: BurnEntry, details: BurnDisplayDetails): string {
  if (details.isSyncedTotal) {
    return details.explanation ?? 'Synced total calorie burn';
  }

  if (entry.sourceType === 'synced_active_calories') {
    const duration = entry.durationMinutes > 0 ? ` · ${entry.durationMinutes} min` : '';
    return `Active calories${duration} · ${entry.sourceName ?? 'Health Connect'}`;
  }

  return `${entry.durationMinutes} min`;
}

export function foodSearchNutritionSummary(food: Food, units: UnitPreference): string {
  const searchServing = foodSearchServing(food);
  const servingCalories = Math.round((food.caloriesPer100g * searchServing.quantityG) / 100);
  const macros = [
    (food.proteinPer100g ?? 0) > 0 ? `P ${food.proteinPer100g!.toFixed(0)}g` : null,
    (food.carbsPer100g ?? 0) > 0 ? `C ${food.carbsPer100g!.toFixed(0)}g` : null,
    (food.fatPer100g ?? 0) > 0 ? `F ${food.fatPer100g!.toFixed(0)}g` : null,
  ]
    .filter(Boolean)
    .join(' · ');

  const energySummary = searchServing.isListed
    ? `${formatEnergy(servingCalories, units)} · ${searchServing.description} · ${searchServing.qualityLabel} · ${formatEnergyPer100g(food.caloriesPer100g, units)}`
    : formatEnergyPer100g(food.caloriesPer100g, units);

  return `${energySummary}${macros ? ` · ${macros}` : ''}`;
}

export function formatMacroValue(value: number): string {
  return Number(value.toFixed(1)).toString();
}

export function formatMacroLine(totals: MacroTotals): string {
  return MACRO_CONFIG.map(
    (macro) => `${macro.shortLabel} ${formatMacroValue(totals[macro.key])}g`
  ).join(' · ');
}

export function formatFoodMacrosForGrams(food: Food, grams: number): string {
  const scale = grams / 100;
  return formatMacroLine({
    protein: (food.proteinPer100g ?? 0) * scale,
    carbs: (food.carbsPer100g ?? 0) * scale,
    fat: (food.fatPer100g ?? 0) * scale,
  });
}

export function showDatabaseError(error: unknown, fallback: string): void {
  Alert.alert('Database problem', formatDatabaseErrorMessage(error, fallback));
}
