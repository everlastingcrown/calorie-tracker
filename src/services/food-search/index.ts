import { OpenFoodFactsService } from './OpenFoodFactsService';
import { UsdaFoodService } from './UsdaFoodService';
import type { IFoodSearchService } from './FoodSearchService';

export const foodSearchService: IFoodSearchService = new OpenFoodFactsService();
export const usdaFoodService = new UsdaFoodService();
export const openFoodFactsService = new OpenFoodFactsService();
export type { IFoodSearchService };
export { NetworkSearchError, RateLimitError } from './SearchErrors';
