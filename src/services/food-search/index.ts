import { OpenFoodFactsService } from './OpenFoodFactsService';
import type { IFoodSearchService } from './FoodSearchService';

export const foodSearchService: IFoodSearchService = new OpenFoodFactsService();
export const openFoodFactsService = new OpenFoodFactsService();
export type { IFoodSearchService };
export { NetworkSearchError, RateLimitError } from './SearchErrors';
