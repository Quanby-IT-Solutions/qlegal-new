import { describe, expect, it } from "vitest"

import {
	addSignerCapForIenReviewParties,
	buildIenReviewSetQuoteSignersInput,
	buildIenReviewSignerParticipants,
	formatIenReviewPartySummary,
	ienReviewPartyUserId,
	ienReviewSignerRosterRows,
	savedIenReviewSignerCounts,
	selectedIenReviewUserIdsFromSignatories,
	signerRolesFromIenReviewParticipants,
} from "./ien-review-add-signers"

const enp = {
	userId: "enp-1",
	email: "christianenp@yopmail.com",
	firstName: "Christian",
	lastName: "ENP",
	displayName: "Christian ENP",
}

const mixedParties = [
	{
		partyIndex: 0,
		name: "chanosfdsa montesor",
		firstName: "chanosfdsa",
		lastName: "montesor",
		email: null,
		role: undefined,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 1,
		name: "rfqwedasd ntjyukhjk",
		firstName: "rfqwedasd",
		lastName: "ntjyukhjk",
		email: "luketest01@yopmail.com",
		role: "client" as const,
		signingStatus: "to_sign" as const,
		signedAt: null,
		signedLocation: null,
	},
	{
		partyIndex: 2,
		name: "zcxzcxzcx",
		firstName: "zcxzcxzcx",
		lastName: ".",
		email: "clienttestaccount@yopmail.com",
		role: "client" as const,
		signingStatus: "pre_signed" as const,
		signedAt: "2026-11-01",
		signedLocation: "Cebu",
	},
]

describe("buildIenReviewSignerParticipants", () => {
	it("builds ENP plus upload parties and maps mixed roles for the REN modal", () => {
		const participants = buildIenReviewSignerParticipants({
			parties: mixedParties,
			party0Email: "chanomontesor@gmail.com",
			enp,
		})
		expect(participants.map(row => [row.userId, row.email, row.role, row.signingStatus])).toEqual([
			["enp-1", "christianenp@yopmail.com", "enp", undefined],
			[
				ienReviewPartyUserId("chanomontesor@gmail.com"),
				"chanomontesor@gmail.com",
				"client",
				"to_sign",
			],
			[
				ienReviewPartyUserId("luketest01@yopmail.com"),
				"luketest01@yopmail.com",
				"guest_signer",
				"to_sign",
			],
			[
				ienReviewPartyUserId("clienttestaccount@yopmail.com"),
				"clienttestaccount@yopmail.com",
				"guest_signer",
				"pre_signed",
			],
		])
		expect(addSignerCapForIenReviewParties({ participants, enpUserId: enp.userId })).toBe(3)
		expect(formatIenReviewPartySummary(mixedParties)).toBe(
			"3 uploaded parties — 2 still need to sign — 1 already signed (Viewer)"
		)
	})

	it("saves mixed selections as to-sign principals and presigned viewers", () => {
		const participants = buildIenReviewSignerParticipants({
			parties: mixedParties,
			party0Email: "chanomontesor@gmail.com",
			enp,
		})
		const payload = buildIenReviewSetQuoteSignersInput({
			selectedUserIds: selectedIenReviewUserIdsFromSignatories({
				participants,
				enpUserId: enp.userId,
				savedEmails: [],
			}),
			roles: signerRolesFromIenReviewParticipants(participants),
			participants,
			enpUserId: enp.userId,
		})
		expect(payload).toEqual({
			additionalPrincipals: [
				{
					firstName: "chanosfdsa",
					lastName: "montesor",
					email: "chanomontesor@gmail.com",
				},
				{
					firstName: "rfqwedasd",
					lastName: "ntjyukhjk",
					email: "luketest01@yopmail.com",
				},
			],
			additionalEnps: [],
			witnesses: [],
			presignedViewers: [
				{
					firstName: "zcxzcxzcx",
					lastName: ".",
					email: "clienttestaccount@yopmail.com",
				},
			],
		})
	})
	it("document(245): all pre_signed parties are auto Viewers even when unchecked", () => {
		const parties = [
			{
				partyIndex: 0,
				name: "Luke Client",
				firstName: "Luke",
				lastName: "Client",
				email: "luketest01@yopmail.com",
				role: "client" as const,
				signingStatus: "to_sign" as const,
				signedAt: null,
				signedLocation: null,
			},
			{
				partyIndex: 1,
				name: "dasdzxc zxczxc",
				firstName: "dasdzxc",
				lastName: "zxczxc",
				email: "clienttestaccount@yopmail.com",
				role: "client" as const,
				signingStatus: "pre_signed" as const,
				signedAt: "2026-11-04",
				signedLocation: null,
			},
			{
				partyIndex: 2,
				name: "asdasd zxczxvbvvbv",
				firstName: "asdasd",
				lastName: "zxczxvbvvbv",
				email: "chanomontesor@gmail.com",
				role: "client" as const,
				signingStatus: "pre_signed" as const,
				signedAt: "2026-11-04",
				signedLocation: null,
			},
		]
		const participants = buildIenReviewSignerParticipants({
			parties,
			party0Email: "luketest01@yopmail.com",
			enp,
		})
		expect(addSignerCapForIenReviewParties({ participants, enpUserId: enp.userId })).toBe(2)
		const lukeId = ienReviewPartyUserId("luketest01@yopmail.com")
		const dasdzxcId = ienReviewPartyUserId("clienttestaccount@yopmail.com")
		const chanoId = ienReviewPartyUserId("chanomontesor@gmail.com")
		// Live selection only — pre_signed ids in selectedUserIds are ignored for Signers.
		const payload = buildIenReviewSetQuoteSignersInput({
			selectedUserIds: [enp.userId, lukeId],
			roles: signerRolesFromIenReviewParticipants(participants),
			participants,
			enpUserId: enp.userId,
		})
		expect(payload.additionalPrincipals.map(row => row.email)).toEqual(["luketest01@yopmail.com"])
		expect(payload.presignedViewers.map(row => row.email)).toEqual([
			"clienttestaccount@yopmail.com",
			"chanomontesor@gmail.com",
		])
		expect(payload.witnesses).toEqual([])
		expect(
			selectedIenReviewUserIdsFromSignatories({
				participants,
				enpUserId: enp.userId,
				savedEmails: ["luketest01@yopmail.com", "clienttestaccount@yopmail.com"],
			})
		).toEqual(expect.arrayContaining([enp.userId, lukeId]))
		expect(
			selectedIenReviewUserIdsFromSignatories({
				participants,
				enpUserId: enp.userId,
				savedEmails: ["luketest01@yopmail.com", "clienttestaccount@yopmail.com"],
			})
		).not.toContain(dasdzxcId)
		expect(
			selectedIenReviewUserIdsFromSignatories({
				participants,
				enpUserId: enp.userId,
				savedEmails: ["luketest01@yopmail.com", "clienttestaccount@yopmail.com"],
			})
		).not.toContain(chanoId)
		expect(
			formatIenReviewPartySummary(
				parties,
				savedIenReviewSignerCounts([
					{ role: "principal", signedAt: null },
					{ role: "principal", signedAt: "2026-11-04" },
					{ role: "notary", signedAt: null },
				])
			)
		).toMatch(/1 still need to sign/)
		expect(
			formatIenReviewPartySummary(
				parties,
				savedIenReviewSignerCounts([
					{ role: "principal", signedAt: null },
					{ role: "principal", signedAt: "2026-11-04" },
					{ role: "notary", signedAt: null },
				])
			)
		).toMatch(/1 already signed \(Viewer\)/)
	})
})

describe("ienReviewSignerRosterRows (mobile Witnesses card)", () => {
	const participants = buildIenReviewSignerParticipants({
		parties: mixedParties,
		party0Email: "chanomontesor@gmail.com",
		enp,
	})

	it("before signers are saved lists only the already-signed party as a Viewer", () => {
		expect(
			ienReviewSignerRosterRows({
				participants,
				enpUserId: enp.userId,
				selectedUserIds: [enp.userId],
				signersConfirmed: false,
			})
		).toEqual([
			{
				key: ienReviewPartyUserId("clienttestaccount@yopmail.com"),
				name: "zcxzcxzcx .",
				sub: "Uploaded party · already signed",
				viewer: true,
			},
		])
	})

	it("after saving lists live signers, then the ENP (signs last), then Viewers", () => {
		const rows = ienReviewSignerRosterRows({
			participants,
			enpUserId: enp.userId,
			selectedUserIds: [ienReviewPartyUserId("luketest01@yopmail.com"), enp.userId],
			signersConfirmed: true,
		})
		expect(rows.map(row => [row.name, row.sub, row.viewer])).toEqual([
			["rfqwedasd ntjyukhjk", "Principal · signs in session", false],
			["Christian ENP", "ENP · signs last", false],
			["zcxzcxzcx .", "Uploaded party · already signed", true],
		])
	})
})
