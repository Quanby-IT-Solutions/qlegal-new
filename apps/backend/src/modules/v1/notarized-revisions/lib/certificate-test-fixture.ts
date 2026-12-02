/** T-015b test fixture: an Acknowledgment on layout v11, synced to SC, with one eDST stamp. */

import { certificateValuesOf, type CertificateRecords } from "./certificate-overrides"
import { parseRenderInput } from "./render-snapshot"

export const BASE = parseRenderInput({
	enp: {
		fullName: "Elena Cruz Santos",
		rollNumber: "ENP-88421",
		commissionNumber: "HOST-77",
		commissionValidUntil: "2028-12-31",
		ptrNumber: "PTR-1",
		ptrDate: "2026-01-15",
		ptrPlace: "Cebu City",
		ibpNumber: "IBP-1",
		ibpDate: "2026-01-15",
		ibpChapter: "Cebu",
		email: "elena@notario.example",
		businessAddress: "1 Host Street, Cebu",
		mcleComplianceNumber: "MCLE-1",
		mcleComplianceDate: "2026-01-15",
		ulasCompliance: null,
		signatureImage: null,
	},
	enb: { docNo: 14, pageNo: 2, book: "IX", series: "MMXXVI", display: "Doc 14 / Page 2 / Book IX" },
	edst: {
		status: "PAID",
		reference: "BIR-1",
		amount: "PHP 250.00",
		dsCode: "DS",
		docType: "SPA",
		stamps: [{ amount: "PHP 250.00", dsCode: "DS" }],
	},
	affiants: [
		{
			fullName: "Pedro Alvarez",
			competentEvidence: {
				idType: "UMID",
				idNumber: "UM-1",
				issuedOn: "2019-03-01",
				issuedPlace: "Cebu",
			},
		},
	],
	actType: "ACKNOWLEDGMENT",
	verifyUrl: "https://verify.example/act",
	qrPayload: "https://verify.example/act/1",
	notarizedAt: "2026-04-15T02:00:00.000Z",
	ipLocation: "Cebu City",
	mode: "IEN",
})

export const RECORDS: CertificateRecords = {
	registryActType: "Acknowledgment",
	registryTitle: "Special Power of Attorney",
	scSynced: true,
	enpProfile: {
		fullName: "Elena Cruz Santos",
		rollNumber: "ENP-88421",
		commissionNumber: "HOST-77",
	},
	sealRecord: certificateValuesOf(BASE),
}
