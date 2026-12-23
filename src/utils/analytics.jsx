import { GoogleAnalytics, GoogleTagManager } from '@next/third-parties/google';

// T-187: trimmed because Production's GA id was saved with a trailing newline.
// It lands inside an inline script's string, which made the whole script a
// syntax error: every page threw and Google Analytics never started.
const GA_ID = process.env.NEXT_PUBLIC_GA_ID?.trim();
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID?.trim();

export default function Analytics() {
  return (
    <>
      {GA_ID && <GoogleAnalytics gaId={GA_ID} />}
      {GTM_ID && <GoogleTagManager gtmId={GTM_ID} />}
    </>
  );
}
