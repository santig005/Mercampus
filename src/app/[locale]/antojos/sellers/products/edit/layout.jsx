import { privatePageTitle } from '@/lib/page-metadata';

export const generateMetadata = privatePageTitle('products');

export default function layout({ children }) {
  return children;
}
