import type { IHealthService } from "./HealthService";
import type { HealthReading } from "@/types";

export class GoogleHealthService implements IHealthService {
  async isAvailable(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health-connect
    return false;
  }

  async requestPermissions(): Promise<boolean> {
    // TODO (issue: fitness integration): implement via react-native-health-connect
    return false;
  }

  async getCaloriesBurned(_date: string): Promise<HealthReading[]> {
    // TODO (issue: fitness integration): implement via react-native-health-connect
    return [];
  }
}
