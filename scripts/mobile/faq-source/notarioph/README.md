# NotarioPH FAQ snapshot

`faq-content.ts` is an exact copy of `apps/web/features/home/lib/faq-content.ts` from the
branch `origin/mt/notario-merged-web`, at commit `daf4b0fdc26b877990af16896a4eec733af0decc`
(icebell, 2026-10-14). It is the question list the NotarioPH website renders
(`features/home/faq.tsx` imports only `faqs` and `faqCategories` from it).

`scripts/mobile/faq-content-sync.mjs` reads it instead of this branch's `apps/web`, whose FAQ
is the QLegal site's. The one alias the file imports, `@/core/brand/brand`, is stubbed inside
the script with the NotarioPH values (`name: "NotarioPH by Qlegal"`, `shortName: "NotarioPH"`,
from `packages/contracts/src/common/brand.ts` on that branch).

Not vendored, on purpose: `faq-fees-policies-content.ts`, `business-token-policy-content.ts`
and `faq-accordion-content.ts`. At the commit above nothing on the website's FAQ page renders
the first two (`feeFaqs` / `policyFaqs` are exported but not imported by `faq.tsx`), and the
accordion file only feeds the SEO structured data.

## Spelling the app corrects

The snapshot stays an exact copy. `SPELLING_CORRECTIONS` in `faq-content-sync.mjs` fixes
spelling (never wording) as the Dart is generated: today only "QRedits" to "Qredits"
(MQA-13 T). When the website carries the fix, a refresh makes the entry a no-op; delete it.

## Refresh

```bash
git fetch origin mt/notario-merged-web
git show "origin/mt/notario-merged-web:apps/web/features/home/lib/faq-content.ts" \
  > scripts/mobile/faq-source/notarioph/faq-content.ts
node scripts/mobile/faq-content-sync.mjs        # regenerate the Dart
```

Then update the commit hash above. Delete this folder once `mt/notario-merged-web` is merged
and the script can read `apps/web` again.
