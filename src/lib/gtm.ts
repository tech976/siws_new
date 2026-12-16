/**
 * Google Tag Manager, loaded on every page under Google Consent Mode v2.
 *
 * TWO CONTAINERS, ON PURPOSE. SIWS supplied GTM-NSNBH555 (2026-12-14) and then
 * GTM-WBW5XBP2 (2026-12-16), and chose to run both (2026-12-16). They share
 * one dataLayer and one set of consent defaults. If both send page views to
 * the same GA4 property, visits are counted twice — configure GA4 in one of
 * them only.
 *
 * The containers load for every visitor, so they are in the page source and
 * Google's install checks find them. What the tags inside them may STORE is
 * governed by the cookie banner: `analytics_storage` starts as "denied" and is
 * only "granted" for a visitor who accepted analytics. Advertising signals are
 * denied for everyone, always: the site does not advertise, and the cookie
 * notice promises analytics without profiling.
 *
 * `analyticsGranted` is worked out on the server from the consent cookie, so a
 * returning visitor who already said yes starts granted. A visitor who answers
 * the banner mid-visit is updated in the browser by `Analytics` (consent
 * 'update'), without a reload.
 *
 * `NEXT_PUBLIC_GTM_ID` overrides the list (comma-separated); set it to `off`
 * to stop loading GTM without a code change.
 */
const configured = process.env.NEXT_PUBLIC_GTM_ID || 'GTM-NSNBH555,GTM-WBW5XBP2'

export const GTM_IDS: string[] = configured
  .split(',')
  .map((id) => id.trim())
  .filter((id) => /^GTM-[A-Z0-9]+$/.test(id))

/**
 * The inline head script: the dataLayer and `gtag`, the consent defaults, then
 * the standard GTM loader once per container. The loader pushes the `gtm.js`
 * start event that a container's "All Pages" trigger fires on, which a bare
 * `gtm.js` script tag does not.
 */
export const gtmHeadScript = (analyticsGranted: boolean): string | null => {
  if (GTM_IDS.length === 0) return null
  const analytics = analyticsGranted ? 'granted' : 'denied'
  const loaders = GTM_IDS.map(
    (id) => `(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;
j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer',${JSON.stringify(id)});`,
  ).join('\n')
  return `window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{analytics_storage:'${analytics}',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied',wait_for_update:500});
gtag('js',new Date());
${loaders}`
}
