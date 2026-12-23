import { privatePageTitle } from '@/lib/page-metadata';

export const generateMetadata = privatePageTitle('adminReports');

export default function layout({ children }) {
  return children;
}
