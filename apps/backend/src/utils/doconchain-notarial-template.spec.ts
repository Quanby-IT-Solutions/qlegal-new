import {
	buildDoconchainCreateProjectMultipart,
	multipartContainsIntactPdf,
} from "../services/doconchain/doconchain-multipart"
import { assertDoconchainUploadablePdf } from "./assert-doconchain-uploadable-pdf"
import { buildDoconchainStampJsonFromEnpRow } from "./build-doconchain-document-stamp"
import {
	buildDoconchainNotarialCertificate,
	doconchainCertificatePageCount,
	doconchainCertificateTitle,
	doconchainCountWord,
	notarialActReplacesFilenameJurat,
	resolveDoconchainNotarialTemplate,
} from "./doconchain-notarial-template"

const SIGNED_AT = new Date("2026-08-18T02:24:15.000Z")

describe("doconchain notarial templates", () => {
	it("maps notarization types to document_stamp title headings", () => {
		expect(doconchainCertificateTitle("acknowledgment")).toBe("ACKNOWLEDGMENT")
		expect(doconchainCertificateTitle("jurat")).toBe("JURAT")
		expect(doconchainCertificateTitle("oath_affirmation")).toBe("AFFIRMATION OR OATH")
		expect(doconchainCertificateTitle("signature_witnessing")).toBe("SIGNATURE WITNESSING")
		expect(doconchainCertificateTitle(null)).toBeNull()
	})

	it("maps jurats, motor-vehicle deeds, and land instruments", () => {
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Affidavit of Loss",
				notarizationType: "jurat",
			})
		).toBe(1)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Deed of Absolute Sale",
				notarizationType: "jurat",
			})
		).toBe(1)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Deed of Sale of Motor Vehicle",
				notarizationType: "Jurat",
			})
		).toBe(1)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Special Power of Attorney",
				notarizationType: "jurat",
			})
		).toBe(1)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Contract Affecting Land",
				notarizationType: "jurat",
			})
		).toBe(1)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Deed of Sale of Motor Vehicle",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Special Power of Attorney",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Affidavit of Loss",
				notarizationType: "oath_affirmation",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "SPA",
				notarizationType: "signature_witnessing",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Contract of Lease",
				notarizationType: "copy_certification",
			})
		).toBe(0)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Deed of Absolute Sale",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Contract Affecting Land",
			})
		).toBe(3)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Deed of Absolute Sale (Contract Affecting Land)",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "Deed of Absolute Sale of Motor Vehicle",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "GSIS Board of Trustees Petition",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(
			resolveDoconchainNotarialTemplate({
				documentType: "AFFIDAVIT OF LOSS - JAELA.pdf",
				notarizationType: "acknowledgment",
			})
		).toBe(2)
		expect(resolveDoconchainNotarialTemplate({ documentType: "Affidavit of Loss" })).toBe(1)
		expect(
			notarialActReplacesFilenameJurat({
				documentName: "AFFIDAVIT OF LOSS - JAELA.pdf",
				documentType: "GSIS Board of Trustees Petition",
				notarizationType: "acknowledgment",
			})
		).toBe(true)
		expect(
			notarialActReplacesFilenameJurat({
				documentName: "AFFIDAVIT OF LOSS - JAELA.pdf",
				notarizationType: "jurat",
			})
		).toBe(false)
		expect(
			resolveDoconchainNotarialTemplate({ documentType: "Deed of Absolute Sale of Motor Vehicle" })
		).toBe(2)
	})

	it("writes the General Affidavit with Jurat certificate", () => {
		expect(
			buildDoconchainNotarialCertificate({
				template: 1,
				signedAt: SIGNED_AT,
				pageCount: 2,
			})
		).toEqual({
			template: 1,
			mainText:
				"**SUBSCRIBED AND SWORN** to before me through electronic means this <u>**18th day of August, 2026**</u>, in accordance with the Rules on Electronic Notarization, with the affiant showing the following competent evidence of identity.",
		})
	})

	it("writes the motor-vehicle acknowledgment with the page count", () => {
		const certificate = buildDoconchainNotarialCertificate({
			template: 2,
			signedAt: SIGNED_AT,
			pageCount: 2,
		})
		expect(certificate.mainText).toBe(
			"**BEFORE ME,** an Electronic Notary Public in the Philippines, the following persons appeared personally or through electronic means, in accordance with the Rules on Electronic Notarization, this <u>**18th day of August, 2026**</u>:"
		)
		expect(certificate.additionalTexts?.[0]).toContain("consisting of two (2) pages")
		expect(certificate.additionalTexts?.[1]).toContain("<u>**18th day of August, 2026**</u>")
	})

	it("writes the land acknowledgment with split date, pages, and parcels", () => {
		const certificate = buildDoconchainNotarialCertificate({
			template: 3,
			signedAt: SIGNED_AT,
			pageCount: 3,
			parcelCount: 1,
		})
		expect(certificate.mainText).toContain(
			"<u>**18th**</u> day of <u>**August**</u>, 20<u>**26**</u>"
		)
		expect(certificate.additionalTexts?.[0]).toContain(
			"consisting of <u>**three**</u> (<u>**3**</u>) pages"
		)
		expect(certificate.additionalTexts?.[0]).toContain(
			"involves <u>**one**</u> (<u>**1**</u>) parcel of land"
		)
		expect(certificate.additionalTexts?.[1]).toContain("20<u>**26**</u>")
	})

	it("builds a Create Project upload for a normal act and for each dedicated template", () => {
		const pdf = Buffer.from("%PDF-1.7\n1 0 obj << /Type /Page >> endobj\n%%EOF")
		const enp = {
			prefix: null,
			firstName: "Jocelyn",
			lastName: "Isanan Racho",
			suffix: null,
			email: "attyjocelyn@gmail.com",
			rollNo: "123456",
			rollDate: new Date("2018-06-05T12:00:00.000Z"),
			npnCommissionNo: "34864565256",
			commissionValidUntil: new Date("2027-12-31T12:00:00.000Z"),
			ptrNo: "854565",
			ptrLocation: "Cebu City",
			ptrDate: new Date("2023-01-15T12:00:00.000Z"),
			ibpNo: "0068945",
			ibpDate: "Dec 18, 2024 (for 2025)",
			mcleNo: "098765400",
			mclePeriod: "VIII",
			mcleDate: new Date("2023-04-14T12:00:00.000Z"),
			notaryAddress: "Uranus St Dreamland, Mandaluyong City",
		}
		const quotes = [
			{
				documentType: "Special Power of Attorney",
				notarizationType: "acknowledgment",
				template: 2,
			},
			{ documentType: "Affidavit of Loss", notarizationType: "jurat", template: 1 },
			{
				documentType: "Deed of Sale of Motor Vehicle",
				notarizationType: "acknowledgment",
				template: 2,
			},
			{
				documentType: "Deed of Absolute Sale",
				notarizationType: "acknowledgment",
				template: 2,
			},
		] as const

		for (const quote of quotes) {
			const template = resolveDoconchainNotarialTemplate(quote)
			expect(template).toBe(quote.template)
			const certificate =
				template === 0
					? null
					: buildDoconchainNotarialCertificate({
							template,
							signedAt: SIGNED_AT,
							pageCount: doconchainCertificatePageCount(pdf),
						})
			const documentStampJson = buildDoconchainStampJsonFromEnpRow(enp, {
				sessionMode: "remote",
				layout: "live",
				certificate,
			})
			const stamp = JSON.parse(documentStampJson) as {
				seal: { enp_name: string }
				notary_info: { roll_no: string }
				description?: { main_text: string }
				additional_texts?: string[]
			}
			expect(stamp.seal.enp_name).toBeTruthy()
			expect(stamp.notary_info.roll_no).toBe("123456")
			if (template === 0) {
				expect(stamp.description).toBeUndefined()
				expect(stamp.additional_texts).toBeUndefined()
			} else {
				expect(stamp.description?.main_text).toBeTruthy()
			}
			if (template === 1) expect(stamp.additional_texts).toBeUndefined()
			if (template === 2 || template === 3) expect(stamp.additional_texts?.length).toBe(2)

			assertDoconchainUploadablePdf(pdf)
			const body = buildDoconchainCreateProjectMultipart({
				boundary: "QLDCnotarize",
				fields: {
					document_stamp: documentStampJson,
					document_password: "test-password",
					notarial_template: String(template),
					type: "DOCUMENT",
				},
				pdf,
			})
			expect(multipartContainsIntactPdf(body, pdf)).toBe(true)
			expect(body.toString("utf8")).toContain(`name="notarial_template"\r\n\r\n${template}\r\n`)
		}
	})

	it("counts the certificate page DocOnChain appends", () => {
		expect(doconchainCountWord(21)).toBe("twenty-one")
		const onePage = Buffer.from("%PDF-1.7\n1 0 obj << /Type /Page >> endobj\n%%EOF")
		expect(doconchainCertificatePageCount(onePage)).toBe(2)
		expect(doconchainCertificatePageCount(Buffer.from("%PDF-1.7\n%%EOF"))).toBe(2)
	})
})
