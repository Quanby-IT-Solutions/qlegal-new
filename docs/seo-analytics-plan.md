# SEO and Analytics Plan

## Immediate Analytics Checks

1. Set `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XQEGCRZNQ2` in the production and staging host `.env`.
2. If the web image is built outside the VPS compose flow, pass the same variable to that image build.
3. Rebuild/redeploy the web app.
4. Verify page source on `https://quanbylegal.com/` contains `googletagmanager.com/gtag/js?id=G-XQEGCRZNQ2`.
5. Open Google Analytics Realtime, visit the site, and confirm a live user appears.

GA4 reports can take 24-48 hours to settle, but Realtime should confirm collection much sooner after
the tag is deployed and traffic reaches the site.

## Technical SEO Baseline

- Keep `https://quanbylegal.com/sitemap.xml` submitted in Google Search Console.
- Use URL Inspection for `/`, `/register`, `/enp-commission-application`, `/verify/document`, and
  `/talk-to-sales` after each major release.
- Keep authenticated, tokenized, and record-specific pages out of the sitemap and marked `noindex`
  where they can be reached publicly.
- Review Search Console weekly for indexing errors, sitemap fetch errors, and pages blocked by
  robots unexpectedly.

## Public Page Tagging Checklist

Every indexable public page should have:

- A unique title using the primary search intent.
- A human-readable meta description around the actual page offer.
- A canonical URL.
- Open Graph title, description, and image when the page is likely to be shared.
- Structured data when the page represents the organization, service, FAQ, or a verification tool.
- One clear H1 matching the page topic.
- Internal links from the homepage or footer when the page should rank.

## Keyword/Page Map

- `/` targets `electronic notarization Philippines`, `online notarization Philippines`, and
  `remote notarization Philippines`.
- `/register` targets account creation and starting a notarization.
- `/enp-commission-application` targets lawyers applying to become Electronic Notaries Public.
- `/enp-partner-network` targets commissioned ENPs joining the QLegal network.
- `/verify/document` targets notarized document verification.
- `/verify/enp-commission` targets ENP commission status verification.
- `/talk-to-sales` targets enterprise and business notarization demos.

## Content Opportunities

- Add focused public pages for common document types once legal/compliance approves copy:
  affidavits, deeds, board resolutions, secretary certificates, contracts, and authorizations.
- Add explainers for IEN vs REN, ENP requirements, verification steps, and expected notarization
  turnaround.
- Keep legal claims specific and source-backed; do not overstate Supreme Court accreditation beyond
  approved wording.
