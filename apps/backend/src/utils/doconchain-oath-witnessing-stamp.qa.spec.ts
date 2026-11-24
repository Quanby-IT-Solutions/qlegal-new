import {
	buildDoconchainStampJsonFromEnpRow,
	toDoconchainCreateProjectStamp,
} from "./build-doconchain-document-stamp"
import {
	buildDoconchainNotarialCertificate,
	doconchainCertificateTitle,
	resolveDoconchainNotarialTemplate,
} from "./doconchain-notarial-template"

const enp = {
	prefix: null,
	firstName: "Roward",
	lastName: "Tubog",
	suffix: null,
	sealDisplayName: null,
	email: "rowardjt@gmail.com",
	rollNo: "98043",
	rollDate: null,
	npnCommissionNo: "NPN-2026-00071",
	commissionValidUntil: new Date("2027-12-31"),
	ptrNo: "1408738",
	ptrLocation: "Negros Oriental",
	ptrDate: new Date("2026-03-18"),
	ibpNo: "537752",
	ibpDate: null,
	ibpChapter: null,
	mcleStatus: null,
	mcleNo: "IX-0003376",
	mclePeriod: "Valid until 04/14/2031",
	mcleDate: new Date("2026-08-27"),
	ulasCompliance: "Exempt",
	notaryAddress: "Latason, Mayabon, Zamboanguita, Negros Oriental 6218",
}

describe("DocOnChain oath / signature witnessing stamp QA", () => {
	it.each([
		{
			act: "oath_affirmation" as const,
			documentType: "Contract of Lease",
			expectedTitle: "AFFIRMATION OR OATH",
			expectedTemplate: 2 as const,
		},
		{
			act: "signature_witnessing" as const,
			documentType: "SPA",
			expectedTitle: "SIGNATURE WITNESSING",
			expectedTemplate: 2 as const,
		},
	])(
		"sends template 2 + title for $act on Create Project",
		({ act, documentType, expectedTitle, expectedTemplate }) => {
			const template = resolveDoconchainNotarialTemplate({
				documentType,
				notarizationType: act,
			})
			expect(template).toBe(expectedTemplate)
			expect(doconchainCertificateTitle(act)).toBe(expectedTitle)

			const certificate = buildDoconchainNotarialCertificate({
				template: expectedTemplate,
				signedAt: new Date("2026-10-29T03:06:56.000Z"),
				pageCount: 2,
			})
			const raw = buildDoconchainStampJsonFromEnpRow(enp, {
				layout: "live",
				sessionMode: "remote",
				title: doconchainCertificateTitle(act),
				certificate,
				electronicNotary: {
					signedAt: new Date("2026-10-29T03:06:56.000Z"),
					ipLocation: "Iloilo City, Western Visayas, Philippines",
				},
				signers: [
					{
						name: "Jovet Signer",
						validIdType: "Philippine Passport",
						validIdNumber: "P5539812A",
						idDateOfIssuance: new Date("2024-10-08T00:00:00.000Z"),
						idPlaceOfIssuance: "DFA Cebu",
						email: "jovet-signer@maildrop.cc",
					},
				],
			})
			const sent = JSON.parse(toDoconchainCreateProjectStamp(raw)) as {
				title?: string
				description?: { main_text?: string }
				additional_texts?: string[]
				notary_info?: { mode_of_notarization?: string }
			}

			expect(sent.title).toBe(expectedTitle)
			expect(sent.description?.main_text).toMatch(/BEFORE ME/i)
			expect(sent.additional_texts).toHaveLength(2)
			expect(sent.notary_info?.mode_of_notarization).toBe("REN (Remote Electronic Notarization)")
		}
	)
})
