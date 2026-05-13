import { OpenFoodFactsService } from './OpenFoodFactsService';
import { UsdaFoodService } from './UsdaFoodService';
import type { IFoodSearchService } from './FoodSearchService';

export const foodSearchService: IFoodSearchService = new OpenFoodFactsService();
export const usdaFoodService = new UsdaFoodService();
export type { IFoodSearchService };
export { RateLimitError } from './UsdaFoodService';
