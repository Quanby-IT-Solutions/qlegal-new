import { afterEach, describe, expect, it, vi } from "vitest"

import type { UserProfile } from "@repo/contracts"

import { generateCsvContent, type RegistryAct } from "./fixtures"
import { buildNotarialRegisterHtml, documentSigningStatusLabel } from "./notarial-register-export"
import { partyIdLines } from "./party-id-lines"

const profile = {
	name: "Clarence Ballerass Vega",
	namePrefix: null,
	rollNumber: "12345",
	commissionNumber: "NPN-1",
	rollDate: null,
	commissionExpiry: null,
	officeAddress: "Pasay",
} as UserProfile

function registerAct(purposeOfNotarization: string | null): RegistryAct {
	return {
		id: "act-1",
		registryNo: "ACT-2026-001",
		entryNumber: "1-1-10-2026",
		completionStatus: "completed",
		incompleteReason: null,
		incompleteCircumstances: null,
		voidRequestReason: null,
		voidRequestedAt: null,
		voidRequestedByUserId: null,
		voidRequestAttachmentFileId: null,
		voidReason: null,
		executedAt: "2026-10-21T02:00:00.000Z",
		date: "2026-10-21",
		documentTitle: "Affidavit of Loss",
		actType: "acknowledgment",
		fee: 110,
		feeRemarks: null,
		scSync: "pending",
		nrid: "—",
		nrn: "—",
		bookNo: "10",
		pageNo: "1",
		appointmentId: "appt-1",
		appointmentPurpose: null,
		purposeOfNotarization,
		sessionMode: "remote",
		signingMode: null,
		notarizationLocation: "Pasay",
		principals: [{ name: "Ana Cruz", role: "principal" }],
		principalEnbSignatures: [],
		ienNotarialAttestations: [],
		partyIdentityEvidence: [],
		witnesses: [],
		location: "Pasay",
		documentUrl: "",
		documentFileObjectId: "file-1",
		projectUuid: null,
		documentCode: null,
		documentPassword: null,
		enbAccessRequests: [],
		storageExpiresAt: "2027-01-21T02:00:00.000Z",
		storageStatus: "active",
		storageDaysRemaining: 90,
		scFailureReason: null,
		scFailureTimestamp: null,
		pdfUploadPending: false,
		commissionInactive: false,
	}
}

describe("buildNotarialRegisterHtml document title", () => {
	const fileTitle = "Calling Cards.pdf"

	it("prints the document title and Pre-signed with its date and place", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					documentTitle: fileTitle,
					signingMode: "pre_signed",
					preSignedFacts: [{ signedAt: "2026-10-21", signedLocation: "Quezon City" }],
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain(
			`<td class="manual">${fileTitle}<br />Pre-signed<div class="muted">Signed 21 October 2026, Quezon City</div></td>`
		)
		expect(html).not.toContain("Signed/For Signature")
		expect(html).not.toContain("For Signature")
		expect(html).toContain("<li>notarized</li>")
	})

	it("prints the document title and For Signature for an entry signed in the session", () => {
		const html = buildNotarialRegisterHtml(
			[{ ...registerAct(null), documentTitle: fileTitle, signingMode: "live" }],
			{
				profile,
				assetOrigin: "https://example.test",
			}
		)

		expect(html).toContain(`<td class="manual">${fileTitle}<br />For Signature</td>`)
		expect(html).not.toContain("Signed/For Signature")
		expect(html).not.toContain("Pre-signed")
	})

	it("prints the document title and For Signature when the signing mode was not stored", () => {
		const html = buildNotarialRegisterHtml([{ ...registerAct(null), documentTitle: fileTitle }], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).toContain(`<td class="manual">${fileTitle}<br />For Signature</td>`)
	})

	it("labels each signing mode with exactly one status", () => {
		expect(documentSigningStatusLabel({ signingMode: "pre_signed" })).toBe("Pre-signed")
		expect(documentSigningStatusLabel({ signingMode: "live" })).toBe("For Signature")
		expect(documentSigningStatusLabel({ signingMode: null })).toBe("For Signature")
	})
})

describe("buildNotarialRegisterHtml status and remarks", () => {
	it("prints void with the reason already entered when the entry was voided", () => {
		const html = buildNotarialRegisterHtml(
			[{ ...registerAct(null), completionStatus: "void", voidReason: "Wrong principal name" }],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("<li>void</li>")
		expect(html).toContain("Wrong principal name")
		expect(html).not.toContain("Void. Reason")
		expect(html).not.toContain("Completed")
	})

	it("prints not completed with the recorded reason", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					completionStatus: "incomplete",
					incompleteReason: "Signing stopped before the jurat",
					incompleteCircumstances: "The file would not open",
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("<li>not completed</li>")
		expect(html).toContain("Signing stopped before the jurat. The file would not open")
		expect(html).not.toContain("<li>cancelled</li>")
		expect(html).not.toContain("Completed")
	})

	it("prints cancelled with the recorded no-show reason", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					completionStatus: "incomplete",
					incompleteReason: "Awaiting end of notarization session",
					appointmentStatus: "cancelled",
					appointmentCancelReason: "Client unresponsive (no-show after session start)",
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("<li>cancelled</li>")
		expect(html).toContain("Client unresponsive (no-show after session start)")
		expect(html).not.toContain("Awaiting end of notarization session")
		expect(html).not.toContain("<li>not completed</li>")
		expect(html).not.toContain("Completed")
	})

	it("prints cancelled after seal (tag stays Cancelled; PDF remains in ENB for SCP)", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					completionStatus: "completed",
					appointmentStatus: "cancelled",
					appointmentCancelReason: "Client cancelled after notarization",
					documentUrl: "/api/v1/quicksign/x/notarized-pdf",
					documentFileObjectId: "file-1",
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("<li>cancelled</li>")
		expect(html).toContain("Client cancelled after notarization")
		expect(html).not.toContain("<li>notarized</li>")
	})

	it("prints cancelled after quote payment with the cancel reason as remarks", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					completionStatus: "incomplete",
					incompleteReason: "Client cancelled after paying the quote",
					appointmentStatus: "cancelled",
					appointmentCancelReason: "Client cancelled after paying the quote",
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("<li>cancelled</li>")
		expect(html).toContain("Client cancelled after paying the quote")
		expect(html).not.toContain("<li>notarized</li>")
		expect(html).not.toContain("<li>not completed</li>")
	})
})

describe("buildNotarialRegisterHtml purpose of request", () => {
	it("prints the upload purpose when the entry has no ENB request", () => {
		const html = buildNotarialRegisterHtml([registerAct("Bank requirement")], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).toContain('<div class="req">Bank requirement</div>')
	})

	it("leaves the purpose cell empty when the upload did not record one", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).not.toContain('<div class="req">Bank requirement</div>')
	})
})

describe("buildNotarialRegisterHtml facility name", () => {
	it("underlines Quanby Legal operated by Quanby Solutions, Inc. in English and Filipino", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
		})
		const name = "Quanby Legal operated by Quanby Solutions, Inc."

		expect(html).toContain(
			`in this Electronic Notarial Book, using the facility <span class="facility-line">${name}</span>`
		)
		expect(html).toContain(
			`Sa aklat na ito, na isinagawa gamit ang pasilidad <span class="facility-line">${name}</span>`
		)
		expect(html).not.toContain("Inc..</span>")
		expect(html).not.toContain(`${name}.`)
		expect(html).toContain("border-bottom: 1px solid #000")
		expect(html).toContain("white-space: nowrap")
		expect(html).not.toContain("Electronic Notarial Facility")
		expect(html).not.toContain("Quanby Legal - Electronic")
	})
})

describe("buildNotarialRegisterHtml preview", () => {
	it("leaves the print dialog off when the book is opened for review", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
			autoPrint: false,
		})

		expect(html).not.toContain("window.print")
	})

	it("uses the selected book month in the header when the monthly book has no entries", () => {
		const html = buildNotarialRegisterHtml([], {
			profile,
			assetOrigin: "https://example.test",
			autoPrint: false,
			bookYearKey: "2026-10",
		})

		expect(html).toContain("<strong>BOOK/MONTH NO.</strong>10/10")
		expect(html).toContain("<strong>YEAR NO.</strong>2026")
		expect(html).not.toContain("<strong>BOOK/MONTH NO.</strong>11/11")
	})
})

describe("buildNotarialRegisterHtml document information", () => {
	it("prints the date, document type, principal, and witness", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					executedAt: "2020-01-19T02:00:00.000Z",
					documentTitle: "Lease Contract.pdf",
					principals: [{ name: "Ms. Juan Dela Cruz", role: "principal" }],
					witnesses: ["Ms. Josefa Garcia"],
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain(
			"19 Jan 2020<br />Lease Contract<br /><br />Principal: Ms. Juan Dela Cruz<br />Witness: Ms. Josefa Garcia"
		)
	})
})

describe("buildNotarialRegisterHtml ENP remarks", () => {
	it("prints the remark chosen on a zero-fee quote", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					fee: 0,
					feeRemarks: "Re-notarization after the notary's own error",
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Re-notarization")
		expect(html).not.toContain("after the notary")
		expect(html).not.toContain("Completed")
	})

	it("prints the client's place of signing when the session has no verified location", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					sessionMode: "in_person",
					notarizationLocation: null,
					location: "",
					partySigningLocations: ["Quezon City"],
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Quezon City")
		expect(html).toContain("All parties are within the Philippines")
	})

	it("keeps a verified session location ahead of the client's place of signing", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					sessionMode: "in_person",
					notarizationLocation: "Within the Philippines (Pasay City)",
					location: "Within the Philippines (Pasay City)",
					partySigningLocations: ["Quezon City"],
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Within the Philippines (Pasay City)")
		expect(html).not.toContain("Quezon City")
	})

	it("prints Completed for a notarized row that has no ENP remark", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).toContain("Completed")
		expect(html).not.toContain("Re-notarization after the notary's own error")
	})

	it("keeps an explicit remark on a paid notarized row", () => {
		const html = buildNotarialRegisterHtml(
			[{ ...registerAct(null), fee: 500, feeRemarks: "Collected at the office" }],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Collected at the office")
		expect(html).not.toContain("Completed")
	})
})

describe("buildNotarialRegisterHtml party address", () => {
	it("prints the principal's address and leaves the notary's office off that line", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					principals: [
						{
							name: "Ana Cruz",
							role: "principal",
							address: "12 Mabini St, San Roque, Quezon City",
						},
					],
					witnesses: ["Jose Reyes"],
					witnessAddressByName: { "jose reyes": "8 Luna St, Poblacion, Makati" },
				},
			],
			{ profile, assetOrigin: "https://example.test" }
		)

		expect(html).toContain("Ana Cruz<br />12 Mabini St, San Roque, Quezon City")
		expect(html).toContain("Jose Reyes<br />8 Luna St, Poblacion, Makati")
		expect(html).not.toContain("Ana Cruz<br />Pasay")
		expect(html).not.toContain("Jose Reyes<br />Pasay")
	})

	it("says so, without using the office address, when the principal has no address on file", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			profile,
			assetOrigin: "https://example.test",
		})

		expect(html).toContain("Ana Cruz<br />Address not on file")
		expect(html).not.toContain("Ana Cruz<br />Pasay")
	})
})

describe("buildNotarialRegisterHtml principal column", () => {
	const opts = { profile, assetOrigin: "https://example.test" }

	it("prints a verified principal's name, address and ID type", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					principals: [{ name: "Ana Cruz", role: "principal", address: "1 Rizal St, Pasay" }],
					partyIdentityEvidence: [
						{ name: "Ana Cruz", role: "principal", governmentIdType: "LTO Driver's License" },
					],
				},
			],
			opts
		)

		expect(html).toContain("Ana Cruz<br />1 Rizal St, Pasay")
		expect(html).toContain("LTO Driver's License")
		expect(html).not.toContain("Evidence of identity on file")
	})

	it("lists each of several principals with their own address and ID type", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					principals: [
						{ name: "Ana Cruz", role: "principal", address: "1 Rizal St, Pasay" },
						{ name: "Ben Reyes", role: "principal", address: "2 Mabini St, Makati" },
					],
					partyIdentityEvidence: [
						{ name: "Ben Reyes", role: "principal", governmentIdType: "Philippine Passport" },
						{ name: "Ana Cruz", role: "principal", governmentIdType: "UMID" },
					],
				},
			],
			opts
		)

		expect(html).toContain(
			'<div class="party">Ana Cruz<br />1 Rizal St, Pasay<div class="evidence">UMID</div></div>'
		)
		expect(html).toContain(
			'<div class="party">Ben Reyes<br />2 Mabini St, Makati<div class="evidence">Philippine Passport</div></div>'
		)
	})

	it("says clearly when the address or ID type is missing", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					principals: [{ name: "Ana Cruz", role: "principal", address: null }],
					partyIdentityEvidence: [],
				},
			],
			opts
		)

		expect(html).toContain("Ana Cruz<br />Address not on file")
		expect(html).toContain("ID type not recorded")
		expect(html).not.toContain("Evidence of identity on file")
	})
})

describe("buildNotarialRegisterHtml pre-signed date and place", () => {
	const opts = { profile, assetOrigin: "https://example.test" }

	it("lists each party's signing date and place under Pre-signed", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					signingMode: "pre_signed",
					preSignedFacts: [
						{ signedAt: "2026-10-21", signedLocation: "Quezon City" },
						{ signedAt: "2026-10-22", signedLocation: "Makati" },
					],
				},
			],
			opts
		)
		expect(html).toContain(
			'<td class="manual">Affidavit of Loss<br />Pre-signed<div class="muted">Signed 21 October 2026, Quezon City<br />Signed 22 October 2026, Makati</div></td>'
		)
		expect(html).not.toContain("For Signature")
	})

	it("says what is missing on a pre-signed entry", () => {
		const html = buildNotarialRegisterHtml(
			[{ ...registerAct(null), signingMode: "pre_signed", preSignedFacts: [] }],
			opts
		)
		expect(html).toContain(
			'<td class="manual">Affidavit of Loss<br />Pre-signed<div class="muted">Signed date not recorded, place not recorded</div></td>'
		)
	})

	it("never adds a date or place to For Signature", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					signingMode: "live",
					preSignedFacts: [{ signedAt: "2026-10-21", signedLocation: "Quezon City" }],
				},
			],
			opts
		)
		expect(html).toContain('<td class="manual">Affidavit of Loss<br />For Signature</td>')
		expect(html).not.toContain("Quezon City")
		expect(html).not.toContain("Pre-signed")
	})
})

describe("QUA-621 ID type and number on the print view, CSV and detail", () => {
	const opts = { profile, assetOrigin: "https://example.test" }
	const evidenceAct = (): RegistryAct => ({
		...registerAct(null),
		principals: [{ name: "Maria Santos", role: "principal", address: "1 Rizal St" }],
		witnesses: ["Liza Cruz"],
		witnessAddressByName: { "liza cruz": "9 Bonifacio St" },
		partyIdentityEvidence: [
			{
				name: "Maria Santos",
				role: "principal",
				governmentIdType: "Philippine National ID",
				governmentIdNumber: "CRN-2026-00012345",
			},
			{
				name: "Liza Cruz",
				role: "witness",
				governmentIdType: "Philippine Passport",
				governmentIdNumber: "P1234567A",
			},
		],
	})

	it("prints the type and number for the principal and the witness", () => {
		const html = buildNotarialRegisterHtml([evidenceAct()], opts)
		expect(html).toContain("Philippine National ID, No. CRN-2026-00012345")
		expect(html).toContain("Philippine Passport, No. P1234567A")
	})

	it("keeps the type alone when no number is on file", () => {
		const act = evidenceAct()
		act.partyIdentityEvidence = act.partyIdentityEvidence!.map(e => ({
			...e,
			governmentIdNumber: null,
		}))
		const html = buildNotarialRegisterHtml([act], opts)
		expect(html).toContain("Philippine National ID<")
		expect(html).not.toContain(", No. ")
	})

	it("puts the number in the CSV identity column", () => {
		const csv = generateCsvContent([evidenceAct()])
		expect(csv).toContain("Maria Santos: Philippine National ID, No. CRN-2026-00012345")
		expect(csv).toContain("Liza Cruz: Philippine Passport, No. P1234567A")
	})

	it("lists one ID line per party for the registry detail", () => {
		expect(partyIdLines(evidenceAct(), "principal")).toEqual([
			"Maria Santos: Philippine National ID, No. CRN-2026-00012345",
		])
		expect(partyIdLines(evidenceAct(), "witness")).toEqual([
			"Liza Cruz: Philippine Passport, No. P1234567A",
		])
		expect(partyIdLines({ ...evidenceAct(), witnesses: [] }, "witness")).toEqual([])
		expect(partyIdLines({ ...evidenceAct(), partyIdentityEvidence: [] }, "principal")).toEqual([
			"Maria Santos: ID type not recorded",
		])
	})
})

describe("QUA-621/622 print header, time zone and place", () => {
	const opts = { assetOrigin: "https://example.test" }
	afterEach(() => {
		vi.unstubAllEnvs()
	})

	it("does not repeat the honorific when the profile name already has it", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			...opts,
			profile: { ...profile, name: "Atty. Elena Reyes", namePrefix: "Atty." } as UserProfile,
		})
		expect(html).toContain("<strong>ENP Name:</strong> Atty. Elena Reyes<")
		expect(html).not.toContain("Atty. Atty.")
	})

	it("adds the honorific when the name does not carry it", () => {
		const html = buildNotarialRegisterHtml([registerAct(null)], {
			...opts,
			profile: { ...profile, name: "Elena Reyes", namePrefix: "Atty." } as UserProfile,
		})
		expect(html).toContain("<strong>ENP Name:</strong> Atty. Elena Reyes<")
	})

	it("prints dates and times in Asia/Manila whatever zone the browser is in", () => {
		// 2026-10-21T17:30Z is 22 October 01:30 in Manila, but 21 October in Los Angeles.
		vi.stubEnv("TZ", "America/Los_Angeles")
		const html = buildNotarialRegisterHtml(
			[{ ...registerAct(null), executedAt: "2026-10-21T17:30:00.000Z" }],
			{ ...opts, profile: { ...profile, rollDate: "2026-10-21T17:30:00.000Z" } as UserProfile }
		)
		expect(html).toContain("22 October 2026<br /><br />01:30")
		expect(html).toContain("22 Oct 2026")
		expect(html).not.toContain("21 October 2026")
		expect(html).not.toContain("21 Oct 2026")
	})

	it("prints the appointment location when there is no lobby geolocation (QUA-622)", () => {
		const act = {
			...registerAct(null),
			notarizationLocation: null,
			location: "Makati City",
			appointmentLocation: "Makati City",
		}
		const html = buildNotarialRegisterHtml([act], { ...opts, profile })
		expect(html).toContain("All parties are within the Philippines")
		expect(html).toContain("Makati City")
		const csv = generateCsvContent([act])
		expect(csv).toContain("All parties are within the Philippines; Makati City")
	})

	it("prints the lobby geolocation ahead of the appointment location", () => {
		const act = {
			...registerAct(null),
			notarizationLocation: "Cebu City, Cebu",
			location: "Cebu City, Cebu",
			appointmentLocation: "Makati City",
		}
		const html = buildNotarialRegisterHtml([act], { ...opts, profile })
		expect(html).toContain("Cebu City, Cebu")
		expect(html).not.toContain("Makati City")
		expect(generateCsvContent([act])).not.toContain("Makati City")
	})

	it("falls back to the Philippines statement alone when no place was recorded", () => {
		const act = {
			...registerAct(null),
			notarizationLocation: null,
			location: "—",
			appointmentLocation: null,
			partySigningLocations: [],
		}
		const html = buildNotarialRegisterHtml([act], { ...opts, profile })
		expect(html).toContain("All parties are within the Philippines")
		expect(html).not.toContain("All parties are within the Philippines; ")
		expect(generateCsvContent([act])).toContain("All parties are within the Philippines")
		expect(generateCsvContent([act])).not.toContain("All parties are within the Philippines;")
	})

	it("does not print the Philippines statement twice", () => {
		const html = buildNotarialRegisterHtml(
			[
				{
					...registerAct(null),
					notarizationLocation: null,
					location: "All parties are within the Philippines",
				},
			],
			{ ...opts, profile }
		)
		expect(html).not.toContain("All parties are within the Philippines; All parties")
	})
})
