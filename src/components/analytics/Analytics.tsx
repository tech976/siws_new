'use client'

import Script from 'next/script'
import { useEffect } from 'react'

import { trackEvent } from '@/lib/analytics'

/**
 * Google Analytics 4 and Microsoft Clarity — only with the visitor's consent.
 *
 * SEO audit (2026-10-21): neither was installed, so the school could not see
 * which pages bring enquiries. Two rules decide whether anything loads:
 *
 *  1. The account IDs are set on the server (`NEXT_PUBLIC_GA_ID`,
 *     `NEXT_PUBLIC_CLARITY_ID` in .env). Without them nothing loads at all.
 *  2. The visitor accepted "Analytics" in the cookie banner. `allowed` is
 *     worked out on the server from the consent cookie; after the banner is
 *     answered the page re-renders and this picks the choice up.
 *
 * Google Consent Mode v2: analytics storage is granted (they said yes), and
 * every advertising signal is denied. The site does not advertise, and the
 * cookie notice promises analytics without profiling.
 *
 * Conversions tracked: phone, email and WhatsApp link clicks (here), and
 * enquiry / campus-tour form submissions (in `EnquiryForm`).
 */
/**
 * Google Tag Manager, container supplied by SIWS (2026-12-14).
 *
 * Loaded under the same rule as the rest of this file: only for a visitor who
 * accepted analytics. `NEXT_PUBLIC_GTM_ID` overrides it; set it to `off` to
 * stop loading GTM without a code change.
 *
 * The standard GTM loader rather than a bare `gtm.js` script tag: it pushes the
 * `gtm.js` start event first, which is what the container's "All Pages"
 * trigger fires on. Consent Mode defaults are set before it, so any Google tag
 * configured inside the container inherits analytics-yes, advertising-no.
 */
const GTM_ID = process.env.NEXT_PUBLIC_GTM_ID || 'GTM-NSNBH555'

export const Analytics = ({ allowed }: { allowed: boolean }) => {
  const gaId = process.env.NEXT_PUBLIC_GA_ID
  const clarityId = process.env.NEXT_PUBLIC_CLARITY_ID
  const gtmId = /^GTM-[A-Z0-9]+$/.test(GTM_ID) ? GTM_ID : null

  // One listener for every tel:, mailto: and WhatsApp link on the site.
  useEffect(() => {
    if (!allowed || !gaId) return
    const onClick = (event: MouseEvent) => {
      const link = (event.target as Element | null)?.closest?.('a[href]') as HTMLAnchorElement | null
      if (!link) return
      const href = link.getAttribute('href') ?? ''
      const page = window.location.pathname
      if (href.startsWith('tel:')) trackEvent('phone_click', { page, number: href.slice(4) })
      else if (href.startsWith('mailto:'))
        trackEvent(/admissions@/i.test(href) ? 'admissions_email_click' : 'email_click', { page })
      else if (/(^|\/\/)(wa\.me|api\.whatsapp\.com)\//i.test(href)) trackEvent('whatsapp_click', { page })
    }
    document.addEventListener('click', onClick, { capture: true })
    return () => document.removeEventListener('click', onClick, { capture: true })
  }, [allowed, gaId])

  if (!allowed) return null

  return (
    <>
      {gtmId ? (
        <Script id="gtm" strategy="afterInteractive">
          {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
gtag('js',new Date());
(function(w,d,s,l,i){w[l]=w[l]||[];w[l].push({'gtm.start':new Date().getTime(),event:'gtm.js'});
var f=d.getElementsByTagName(s)[0],j=d.createElement(s),dl=l!='dataLayer'?'&l='+l:'';j.async=true;
j.src='https://www.googletagmanager.com/gtm.js?id='+i+dl;f.parentNode.insertBefore(j,f);
})(window,document,'script','dataLayer',${JSON.stringify(gtmId)});`}
        </Script>
      ) : null}

      {gaId ? (
        <>
          <Script
            src={`https://www.googletagmanager.com/gtag/js?id=${encodeURIComponent(gaId)}`}
            strategy="afterInteractive"
          />
          <Script id="ga4" strategy="afterInteractive">
            {`window.dataLayer=window.dataLayer||[];function gtag(){dataLayer.push(arguments);}
gtag('consent','default',{analytics_storage:'granted',ad_storage:'denied',ad_user_data:'denied',ad_personalization:'denied'});
gtag('js',new Date());
gtag('config',${JSON.stringify(gaId)},{allow_google_signals:false,allow_ad_personalization_signals:false});`}
          </Script>
        </>
      ) : null}

      {clarityId ? (
        <Script id="clarity" strategy="lazyOnload">
          {`(function(c,l,a,r,i,t,y){c[a]=c[a]||function(){(c[a].q=c[a].q||[]).push(arguments)};
t=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;
y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);
})(window,document,"clarity","script",${JSON.stringify(clarityId)});`}
        </Script>
      ) : null}
    </>
  )
}
