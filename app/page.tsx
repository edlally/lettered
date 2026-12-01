import Script from 'next/script';
import { MARKUP } from '@/generated/shell';

// The ring configurator is the original engine, unchanged: its markup is rendered here as-is and its
// script (public/engine/lettered.js) runs once the page is interactive. React never touches the
// inside of this element, so the engine owns its DOM exactly as it did in the single-file page.
export default function ConfiguratorPage() {
  return (
    <>
      <div id="lettered" style={{ display: 'contents' }} dangerouslySetInnerHTML={{ __html: MARKUP }} />
      <Script src="./engine/lettered.js" strategy="afterInteractive" />
    </>
  );
}
