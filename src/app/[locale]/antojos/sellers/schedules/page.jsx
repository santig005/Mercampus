import Schedule from '@/components/seller/Schedule';
import { privatePageTitle } from '@/lib/page-metadata';

export const generateMetadata = privatePageTitle('schedules');

export default function page() {
  return (
    <div>
      <Schedule />
    </div>
  );
}
