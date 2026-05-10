import type { Food } from '@/types';

export interface IFoodSearchService {
  search(query: string): Promise<Food[]>;
  findByBarcode(barcode: string): Promise<Food | null>;
}
