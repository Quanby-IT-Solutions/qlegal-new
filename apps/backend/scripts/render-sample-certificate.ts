/**
 * Render a sample notarial certificate to a file, so the layout can be looked at.
 *
 * **Because the only honest review of a printed legal instrument is looking at it.** The
 * unit tests prove the rows compose correctly and that the seal heuristic still recognises
 * our output; neither can tell you the panel is the right height or that a long business
 * address has pushed the register block off the foot of the page. This renders the real
 * thing, through the real renderer, with no database and no provider.
 *
 * Usage:
 *   pnpm --filter @repo/backend exec tsx scripts/render-sample-certificate.ts [out.pdf]
 *
 * Pass `--long` to render with deliberately overlong values — the case that wraps every
 * composite row and is the one worth checking before a real act goes through.
 */
import { writeFileSync } from "node:fs"

import { PDFDocument } from "pdf-lib"

// Relative, not `@/`: tsx runs this file directly and does not resolve tsconfig paths.
import { renderNotarialStampPdf } from "../src/services/notarized-pdf/render-notarial-stamp"

const out = process.argv.find(a => a.endsWith(".pdf")) ?? "sample-certificate.pdf"
const long = process.argv.includes("--long")

/** The particulars from the approved design, so the output can be compared against it. */
const approved: Record<string, string> = {
	atty_name: "Mavis Montesor",
	roll_no: "29395",
	commission_no: "NPN-2026-00013",
	commission_no_valid_until: "2026-12-04",
	PTR_no: "6034312",
	PTR_no_location: "Mandaluyong City",
	PTR_no_date: "09/30/2026",
	IBP_no: "583375",
	email_address: "mavismontesor@gmail.com",
	business_address: "DOSC Legazpi",
	MCLE_no: "Exempt",
	MCLE_no_date_valid: "09/03/2026",
	MCLE_no_date_until: "01/24/2025",
	mode_of_notarization: "IEN",
	doc_no: "282",
	page_no: "188",
	book_no: "7",
	series_of: "2026",
	quanby_url: "https://app.qlegal.test/verify/document/sample",
	commission_status_url:
		"https://app.qlegal.test/verify/enp-commission?commission=NPN-2026-00013&roll=29395",
}

/** The same certificate with values long enough to wrap every composite row. */
const stressed: Record<string, string> = {
	...approved,
	atty_name: "Ma. Consuelo Bernardette Villanueva-Hernandez",
	business_address:
		"Unit 2704, 27th Floor, One Corporate Centre, Julia Vargas Avenue corner Meralco Avenue, Ortigas Center, Pasig City, Metro Manila 1605",
	email_address: "ma.consuelo.bernardette.villanueva.hernandez@verylongdomainname.example",
	PTR_no_location: "City of San Jose del Monte, Bulacan",
}

async function main(): Promise<void> {
	// A blank source document: the certificate is appended, never overlaid, so what the
	// source contains is irrelevant to the page under review.
	const source = await PDFDocument.create()
	source.addPage([612, 792])

	const pdf = await renderNotarialStampPdf({
		pdf: Buffer.from(await source.save()),
		stampJson: JSON.stringify({
			seal: {
				type: "notary",
				enp_name: long ? stressed.atty_name : approved.atty_name,
				enp_role_number: approved.roll_no,
			},
			notary_info: long ? stressed : approved,
		}),
	})

	writeFileSync(out, pdf)
	console.log(
		`Wrote ${out} (${(pdf.length / 1024).toFixed(0)} KB) — page 2 is the certificate` +
			(long ? ", rendered with overlong values" : "")
	)
}

void main()
