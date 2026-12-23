import { pageTitle } from '@/lib/page-metadata';

export const generateMetadata = pageTitle('pqrs');

export default function layout({ children }) {
  return children;
}
