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

Omit `clauseText` and the certificate uses Qsign's current jurat, acknowledgment, oath, or signature-witnessing template. A missing ENP roll number or a malformed QR payload throws `NotarialRenderError` before any PDF bytes are produced.
