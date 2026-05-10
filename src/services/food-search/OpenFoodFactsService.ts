import type { IFoodSearchService } from "./FoodSearchService";
import type { Food } from "@/types";

export class OpenFoodFactsService implements IFoodSearchService {
  async search(_query: string): Promise<Food[]> {
    // TODO (issue: food search): implement Open Food Facts API integration
    return [];
  }

  async findByBarcode(_barcode: string): Promise<Food | null> {
    // TODO (issue: food search): implement barcode lookup via Open Food Facts
    return null;
  }
}
