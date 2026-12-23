// Icons for the marketplace section (add more as needed)
import AccesoriosIcon from '/public/images/category/accesorios.png';
import MaquillajeIcon from '/public/images/category/maquillaje.png';
import RopaIcon from '/public/images/category/ropa.png';
import { marketplaceCategories } from '@/utils/resources/marketplaceCategories';

const icons = {
  Accesorios: AccesoriosIcon?.src,
  Maquillaje: MaquillajeIcon?.src,
  Ropa: RopaIcon?.src,
};

// Built from the allowed list so a category a product can use always has a
// chip to filter by. A category without an icon gets a text-only chip.
export const marketplaceCategoriesList = ['Todos', ...marketplaceCategories].map(name => ({
  name,
  icon: icons[name] || '',
}));
