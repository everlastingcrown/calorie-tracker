import { useEffect, useState } from 'react';
import type { BrandedFoodDatabaseProgressStage } from '@/services/food-database';

const SLOW_STAGE_THRESHOLD_MS = 10_000;

export function useSlowInstallMessage(
  active: boolean,
  stage: BrandedFoodDatabaseProgressStage | undefined
): boolean {
  const [slowStage, setSlowStage] = useState<BrandedFoodDatabaseProgressStage>();

  useEffect(() => {
    if (!active || !stage || stage === 'complete') return;

    const timeout = setTimeout(() => setSlowStage(stage), SLOW_STAGE_THRESHOLD_MS);
    return () => clearTimeout(timeout);
  }, [active, stage]);

  return active && stage !== undefined && stage !== 'complete' && slowStage === stage;
}
