import { OpenFoodFactsService } from './OpenFoodFactsService';
import type { IFoodSearchService } from './FoodSearchService';

export const foodSearchService: IFoodSearchService = new OpenFoodFactsService();
export type { IFoodSearchService };
