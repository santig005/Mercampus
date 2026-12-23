import { describe, expect, it } from 'vitest';
import { antojosCategories } from '@/utils/resources/categories';
import { marketplaceCategories } from '@/utils/resources/marketplaceCategories';
import { categoriesList } from '@/utils/categoriesList';
import { marketplaceCategoriesList } from '@/utils/marketplaceCategoriesList';

// A product can be saved under any allowed category; without a chip for it
// there is no way to filter to that product. See T-181.
const names = list => list.map(category => category.name);

describe('category chips', () => {
  it('antojos has a chip for every allowed category', () => {
    expect(names(categoriesList)).toEqual(expect.arrayContaining(['Todos', ...antojosCategories]));
  });

  it('marketplace has a chip for every allowed category, in the allowed order', () => {
    expect(names(marketplaceCategoriesList)).toEqual(['Todos', ...marketplaceCategories]);
  });
});
