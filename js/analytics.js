// Counts visits and clicks on "Open Snowball" with Google Analytics.
// Without an id in config.js nothing is loaded.
import { config } from './config.js';

const id = String(config.analyticsId || '');

if (/^G-[A-Z0-9]+$/.test(id)) {
  window.dataLayer = window.dataLayer || [];
  window.gtag = function gtag() { window.dataLayer.push(arguments); };
  window.gtag('js', new Date());
  window.gtag('set', 'linker', { domains: [location.hostname, new URL(config.webUrl).hostname] });
  window.gtag('config', id, { allow_google_signals: false, allow_ad_personalization_signals: false });

  const script = document.createElement('script');
  script.async = true;
  script.src = `https://www.googletagmanager.com/gtag/js?id=${id}`;
  document.head.append(script);

  document.querySelector('.open')?.addEventListener('click', () => {
    window.gtag('event', 'open_snowball', { transport_type: 'beacon' });
  });
}
