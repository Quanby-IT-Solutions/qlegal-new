import { PDFDocument } from "pdf-lib"

import { buildAdobeNotarialCertificatePagePdf } from "./build-adobe-notarial-certificate-page"

const enp = {
	prefix: null,
	firstName: "Christian",
	lastName: "Montesor",
	suffix: null,
	email: "christianmontesor@gmail.com",
	rollNo: "69750",
	rollDate: new Date("2018-06-05"),
	npnCommissionNo: "NPN-2026-00012",
	commissionValidUntil: new Date("2026-12-12"),
	ptrNo: "6034312",
	ptrLocation: "Mandaluyong City",
	ptrDate: new Date("2026-08-29"),
	ibpNo: "583375",
	ibpDate: "",
	mcleNo: "Exempt",
	mclePeriod: "Valid until 01/24/2025",
	mcleDate: new Date("2026-10-27"),
	notaryAddress: "Uranus St Dreamland Subdv Namayan Mandaluyong City",
}

describe("buildAdobeNotarialCertificatePagePdf", () => {
	it("generates a single valid PDF page with the notarial book fields filled in", async () => {
		const bytes = await buildAdobeNotarialCertificatePagePdf({
			enp,
			sessionMode: "in_person",
			notarialBook: { docNo: "30", pageNo: "29", bookNo: "9", seriesOf: "2026" },
			verifyActNumber: "30",
			publicAppUrl: "https://quanbyit.com",
		})
		expect(bytes.subarray(0, 4).toString("ascii")).toBe("%PDF")

		const doc = await PDFDocument.load(bytes)
		expect(doc.getPageCount()).toBe(1)
	}, 15_000)

	it("does not throw when optional profile fields are missing", async () => {
		const bytes = await buildAdobeNotarialCertificatePagePdf({
			enp: {
				...enp,
				ptrLocation: null,
				ptrDate: null,
				ibpDate: null,
				notaryAddress: null,
			},
		})
		expect(bytes.subarray(0, 4).toString("ascii")).toBe("%PDF")
	}, 15_000)

	it("wraps a long business address onto multiple lines without throwing", async () => {
		const bytes = await buildAdobeNotarialCertificatePagePdf({
			enp: {
				...enp,
				notaryAddress:
					"Suite 4500, 45th Floor, One Very Long Corporate Center Tower, 123 Extremely Long Avenue Boulevard, Barangay Something, Quezon City, Metro Manila, Philippines",
			},
			notarialBook: { docNo: "30", pageNo: "29", bookNo: "9", seriesOf: "2026" },
		})
		const doc = await PDFDocument.load(bytes)
		expect(doc.getPageCount()).toBe(1)
	}, 15_000)
})
