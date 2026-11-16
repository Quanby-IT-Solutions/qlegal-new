import { describe, expect, it } from "vitest"

import {
	sessionSignerRolesFromDocumentSigning,
	sessionSignerSlotsFromRoles,
	type DocumentSigningDetails,
} from "@repo/contracts"

import { quoteSeedSignerCount } from "../lib/seed-quote-session-slots"
import {
	buildDraftRequest,
	sessionSeatsFromSigningDetails,
} from "./enp-upload-for-client-dialog"

const twoClientSigningDetails = {
	mode: "live",
	partyStructure: "multiple",
	principalCapacity: "individual",
	parties: [
		{
			partyIndex: 0,
			name: "clients Testing",
			signingStatus: "to_sign",
			appearanceMode: null,
			principalCapacity: "individual",
			signedAt: null,
			signedLocation: null,
			email: null,
		},
		{
			partyIndex: 1,
			name: "Christian Asejo",
			role: "client",
			signingStatus: "to_sign",
			appearanceMode: null,
			principalCapacity: "individual",
			signedAt: null,
			signedLocation: null,
			email: "chanomontesor@gmail.com",
			firstName: "Christian",
			middleName: null,
			lastName: "Asejo",
			suffix: null,
		},
	],
} as DocumentSigningDetails

describe("sessionSeatsFromSigningDetails", () => {
	it("maps two live client parties to ENP + two principal seats", () => {
		expect(sessionSeatsFromSigningDetails(twoClientSigningDetails)).toEqual({
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "principal"],
		})
	})

	it("defaults to ENP + principal when signing details are missing", () => {
		expect(sessionSeatsFromSigningDetails(null)).toEqual({
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
		})
	})
})

describe("buildDraftRequest multi-principal", () => {
	it("seeds request and file seats for two clients so quote init keeps 3 roles", () => {
		const draft = buildDraftRequest({
			enpUserId: "enp_1",
			enpName: "Simon Simone",
			client: {
				id: "client_1",
				name: "clients Testing",
				email: "clienttestaccount@yopmail.com",
			},
			title: "Multi signer upload",
			note: "",
			sessionMode: "remote",
			documents: [
				{
					fileObjectId: "file_1",
					displayName: "Deed.pdf",
					mimeType: "application/pdf",
					sizeBytes: 1024,
				},
			],
			documentPayloads: [
				{
					fileObjectId: "file_1",
					purposeOfNotarization: "Sale",
					notarizationType: "acknowledgment",
					documentType: "Deed of Absolute Sale",
					signingDetails: twoClientSigningDetails,
				},
			],
		})

		expect(draft.expectedSessionSignerCount).toBe(3)
		expect(draft.sessionSignerRoles).toEqual(["enp", "principal", "principal"])
		expect(draft.files[0]?.expectedSessionSignerCount).toBe(3)
		expect(draft.files[0]?.sessionSignerRoles).toEqual(["enp", "principal", "principal"])
		expect(draft.clientAppearanceMode).toBeNull()

		const derivedRoles = sessionSignerRolesFromDocumentSigning({
			mode: "live",
			parties: draft.files[0]!.clientSigningDetails!.parties,
		})
		const signerCount = quoteSeedSignerCount({
			hasClientSigningDetails: true,
			expectedSessionSignerCount: draft.files[0]!.expectedSessionSignerCount,
			derivedRolesLength: derivedRoles.length,
		})
		const slots = sessionSignerSlotsFromRoles(derivedRoles, "2026-11-12T01:00:00.000Z")

		expect(signerCount).toBe(3)
		expect(slots.map(slot => slot.role)).toEqual(["enp", "principal", "principal"])
	})

	it("keeps clientAppearanceMode on hybrid drafts", () => {
		const draft = buildDraftRequest({
			enpUserId: "enp_1",
			enpName: "Simon Simone",
			client: {
				id: "client_1",
				name: "clients Testing",
				email: "clienttestaccount@yopmail.com",
			},
			title: "Hybrid upload",
			note: "",
			sessionMode: "hybrid",
			clientAppearanceMode: "remote",
			documents: [
				{
					fileObjectId: "file_1",
					displayName: "Deed.pdf",
					mimeType: "application/pdf",
					sizeBytes: 1024,
				},
			],
			documentPayloads: [
				{
					fileObjectId: "file_1",
					purposeOfNotarization: "Sale",
					notarizationType: "acknowledgment",
					documentType: "Deed of Absolute Sale",
					signingDetails: twoClientSigningDetails,
				},
			],
		})

		expect(draft.sessionMode).toBe("hybrid")
		expect(draft.clientAppearanceMode).toBe("remote")
	})
})
