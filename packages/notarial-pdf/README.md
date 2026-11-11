# @repo/notarial-pdf

Host-agnostic notarial certificate rendering for Notario.PH by Qlegal and for Qsign. The package needs `pdf-lib`, `qrcode`, and `@repo/contracts`. It does not import NestJS, Drizzle, Supabase, or an application.

Qsign maps its `document_notarizations` rows through one backend adapter. A host passes `NotarialRenderInput` directly.

## Host example

```ts
import { renderNotarialCertificate } from "@repo/notarial-pdf"

const pdf = await renderNotarialCertificate({
  enp: {
    fullName: "Elena Cruz Santos",
    rollNumber: "ENP-88421",
    commissionNumber: "HOST-77",
    commissionValidUntil: "2028-12-31",
    ptrNumber: "PTR-HOST-1",
    ptrDate: "2026-01-15",
    ptrPlace: "Cebu City",
    ibpNumber: "IBP-HOST-1",
    ibpDate: "2026-01-15",
    ibpChapter: "Cebu",
    email: "elena@notario.example",
    businessAddress: "1 Host Street, Cebu",
    mcleComplianceNumber: "MCLE-HOST-1",
    mcleComplianceDate: "2026-01-15",
    ulasCompliance: null,
    signatureImage: null,
  },
  enb: {
    docNo: 14,
    pageNo: 2,
    book: "IX",
    series: "MMXXVI",
    display: "Doc 14 / Page 2 / Book IX / Series MMXXVI",
  },
  edst: {
    status: "PAID",
    amount: "PHP 250.00",
    reference: "BIR-REF-7781",
    paidAt: new Date("2026-04-15T02:00:00.000Z"),
    dsCode: "DS-HOST",
    docType: "Special Power",
  },
  affiants: [
    {
      fullName: "Pedro Alvarez",
      competentEvidence: {
        idType: "Driver License",
        idNumber: "DL-100",
        issuedOn: "2019-03-01",
        issuedPlace: "Cebu",
      },
    },
  ],
  actType: "ACKNOWLEDGMENT",
  clauseText: {
    acknowledgment: "The parties acknowledged this instrument before me.",
  },
  verifyUrl: "https://verify.notario.example/act",
  qrPayload: "https://verify.notario.example/act/ENB-14",
  sealImage: sealPngBytes,
  notarizedAt: new Date("2026-04-15T02:00:00.000Z"),
  ipLocation: "Cebu City",
  mode: "IEN",
})
```

Omit `clauseText` and the certificate uses Qsign's current jurat, acknowledgment, oath, or signature-witnessing template. A missing ENP roll number or a malformed QR payload throws `NotarialRenderError` before any PDF bytes are produced. `notarizedAt` is printed in Asia/Manila: the clause uses `formatManilaSwornDate` ("11th day of November, 2026") and the signature line uses `formatManilaSignedStamp` ("11 November 2026 / 00:30:00 (UTC+8:00)").

## Host pre-check

Call these before rendering when the host must refuse a seal display name that does not fit the Rule I box. They measure Times-Roman through the package's own `pdf-lib` import (`StandardFontEmbedder.for(StandardFonts.TimesRoman)`). They do not read `process.cwd()` or `process.argv`.

- `ruleISealFont()` returns the width measurer.
- `assertRuleISealText({ fullName, rollNumber })` throws `NotarialRenderError` with code `SEAL_NAME_TOO_LONG` and does not create a PDF.
- `planRuleISeal(content, ruleISealFont())` returns the chosen font size and wrapped lines when the name fits.

The Rule I seal paints the name, roll number, and verification text. It does not paint `sealImage`. That field is still required by `NotarialRenderInput` because older layouts embed a commission seal; on the Rule I certificate it is not drawn. A host that only needs the schema satisfied can pass any PNG; qlegal passes a 1×1 placeholder, not the product logo.

`loadNotarialAssets` returns the Notario.PH logo, the Quanby Legal logo, and the Supreme Court seal from `src/notarial-asset-bytes.ts`. That module is generated from `assets/notarial` by `scripts/generate-notarial-asset-bytes.mjs`. The loader does not read the filesystem, `process.cwd()`, or a stack frame.
