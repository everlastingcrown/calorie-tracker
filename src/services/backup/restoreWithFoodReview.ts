import type {
  FoodReferenceReview,
  FoodRestorePolicy,
  ImportResult,
  MissingFoodSource,
} from '@/services/import/ImportService';

/** Review happens after read-only validation and before any restore mutation. */
export async function restoreWithFoodReview(
  restore: (policy?: FoodRestorePolicy) => ImportResult,
  review?: FoodReferenceReview
): Promise<ImportResult> {
  try {
    return restore();
  } catch (error) {
    if ((error as Error)?.name !== 'MissingFoodSourcesError' || !review) throw error;
    const policy = await review(
      (error as Error & { missingSources: MissingFoodSource[] }).missingSources
    );
    if (policy === 'abort') throw error;
    return restore(policy);
  }
}
