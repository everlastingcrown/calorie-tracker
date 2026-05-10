import type { HealthReading } from "@/types";

export interface IHealthService {
  isAvailable(): Promise<boolean>;
  requestPermissions(): Promise<boolean>;
  getCaloriesBurned(date: string): Promise<HealthReading[]>;
}
