import { privatePageTitle } from '@/lib/page-metadata';

export const generateMetadata = privatePageTitle('approving');

export default function layout({ children }) {
  return children;
}
