import { useTranslations } from 'next-intl';

// T-205: why the submit button beside it is off. The element is always there:
// a live region that appears together with its text may not be announced.
// `uploading` is what ImageGrid passes to `onUploadingChange`.
export default function UploadWaitNote({ uploading }) {
  const t = useTranslations('ImageGrid');
  return (
    <p role='status' className={uploading ? 'mt-2 text-sm' : undefined}>
      {uploading && t(uploading === 'removal' ? 'waitForRemoval' : 'waitForUpload')}
    </p>
  );
}
