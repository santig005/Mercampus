import { privatePageTitle } from '@/lib/page-metadata';

export const generateMetadata = privatePageTitle('adminSellers');

export default function layout({ children }) {
  return children;
}
