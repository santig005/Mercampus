import { pageTitle } from '@/lib/page-metadata';

export const generateMetadata = pageTitle('game');

export default function layout({ children }) {
  return children;
}
