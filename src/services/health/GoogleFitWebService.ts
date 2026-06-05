import type { HealthReading } from '@/types';

const GOOGLE_FIT_AGGREGATE_URL = 'https://www.googleapis.com/fitness/v1/users/me/dataset:aggregate';

interface GoogleFitValue {
  fpVal?: number;
  intVal?: number;
}

interface GoogleFitPoint {
  value?: GoogleFitValue[];
}

interface GoogleFitDataset {
  point?: GoogleFitPoint[];
}

interface GoogleFitBucket {
  dataset?: GoogleFitDataset[];
}

interface GoogleFitAggregateResponse {
  bucket?: GoogleFitBucket[];
}

function dateBoundsMillis(date: string): { startTimeMillis: number; endTimeMillis: number } {
  const start = new Date(`${date}T00:00:00`);
  const end = new Date(start);
  end.setDate(end.getDate() + 1);
  const now = Date.now();
  return {
    startTimeMillis: start.getTime(),
    endTimeMillis: Math.min(end.getTime(), Math.max(start.getTime(), now)),
  };
}

function totalCalories(data: GoogleFitAggregateResponse): number {
  return (
    data.bucket?.reduce(
      (bucketSum, bucket) =>
        bucketSum +
        (bucket.dataset?.reduce(
          (datasetSum, dataset) =>
            datasetSum +
            (dataset.point?.reduce(
              (pointSum, point) =>
                pointSum +
                (point.value?.reduce(
                  (valueSum, value) => valueSum + (value.fpVal ?? value.intVal ?? 0),
                  0
                ) ?? 0),
              0
            ) ?? 0),
          0
        ) ?? 0),
      0
    ) ?? 0
  );
}

export class GoogleFitWebService {
  async getCaloriesBurned(accessToken: string, date: string): Promise<HealthReading[]> {
    const { startTimeMillis, endTimeMillis } = dateBoundsMillis(date);
    const response = await fetch(GOOGLE_FIT_AGGREGATE_URL, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        aggregateBy: [{ dataTypeName: 'com.google.calories.expended' }],
        bucketByTime: { durationMillis: endTimeMillis - startTimeMillis },
        startTimeMillis,
        endTimeMillis,
      }),
    });
    if (!response.ok) {
      throw new Error(`Google Fit calorie sync failed (${response.status})`);
    }
    const calories = totalCalories((await response.json()) as GoogleFitAggregateResponse);
    return calories > 0
      ? [
          {
            type: 'total_calories',
            value: calories,
            date,
            source: 'Google Fit',
            endAt: new Date(endTimeMillis).toISOString(),
          },
        ]
      : [];
  }
}
