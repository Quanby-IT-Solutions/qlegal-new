import {
	annotateGuestsWithReviewSigningStatus,
	buildQuicksignDoconchainPlotPayload,
	planReviewDocumentSigners,
	plotDoconchainRoleForGuest,
	shouldGateQuicksignGeneratePlotLink,
} from "./quicksign-plot-signers"

const enp = {
	email: "christianenp@yopmail.com",
	firstName: "Christian",
	lastName: "ENP",
}

describe("buildQuicksignDoconchainPlotPayload", () => {
	it("assigns mixed to_sign parties as Signers, presigned as Viewers, and ENP last", () => {
		const payload = buildQuicksignDoconchainPlotPayload({
			preSignedDocument: true,
			enp,
			guests: [
				{
					email: "chanomontesor@gmail.com",
					firstName: "chano",
					lastName: "montesor",
					role: "principal" as const,
					signingStatus: "to_sign" as const,
					signedAt: null,
				},
				{
					email: "luketest01@yopmail.com",
					firstName: "rfqwedasd",
					lastName: "ntjyukhjk",
					role: "principal" as const,
					signingStatus: "to_sign" as const,
					signedAt: null,
				},
				{
					email: "clienttestaccount@yopmail.com",
					firstName: "zcxzcxzcx",
					lastName: ".",
					role: "principal" as const,
					signingStatus: "pre_signed" as const,
					signedAt: "2026-11-01",
				},
			],
		})

		expect(
			payload.signers.map(row => [row.email, row.signerRole, row.sequence, row.signingOrder])
		).toEqual([
			["chanomontesor@gmail.com", "Signer", 1, 1],
			["luketest01@yopmail.com", "Signer", 1, 2],
		])
		expect(
			payload.viewers.map(row => [row.email, row.signerRole, row.sequence, row.signingOrder])
		).toEqual([["clienttestaccount@yopmail.com", "Viewer", 1, null]])
		expect(payload.enp).toMatchObject({
			email: "christianenp@yopmail.com",
			signerRole: "Signer",
			sequence: 1,
			signingOrder: 3,
		})
		expect(payload.orderedLiveEmails).toEqual(["chanomontesor@gmail.com", "luketest01@yopmail.com"])
	})

	it("registers only Viewers plus the ENP Signer on a pure presigned document", () => {
		const payload = buildQuicksignDoconchainPlotPayload({
			preSignedDocument: true,
			enp,
			guests: [
				{
					email: "ana@example.com",
					firstName: "Ana",
					lastName: "Viewer",
					signingStatus: "pre_signed" as const,
					signedAt: "2026-11-01",
				},
				{
					email: "liza@example.com",
					firstName: "Liza",
					lastName: "Witness",
					signingStatus: "pre_signed" as const,
					signedAt: "2026-10-31",
				},
			],
		})

		expect(payload.signers).toEqual([])
		expect(payload.viewers.map(row => [row.email, row.signerRole, row.signingOrder])).toEqual([
			["ana@example.com", "Viewer", null],
			["liza@example.com", "Viewer", null],
		])
		expect(payload.enp.signerRole).toBe("Signer")
		expect(payload.enp.signingOrder).toBe(1)
	})

	it("registers every party as a Signer on a pure to-sign / live document, ENP last", () => {
		const payload = buildQuicksignDoconchainPlotPayload({
			preSignedDocument: false,
			enp,
			guests: [
				{
					email: "chano@example.com",
					firstName: "chano",
					lastName: "montesor",
					signingStatus: "to_sign" as const,
					signedAt: null,
				},
				{
					email: "luke@example.com",
					firstName: "Luke",
					lastName: "Client",
					signingStatus: "to_sign" as const,
					signedAt: null,
				},
			],
		})

		expect(payload.viewers).toEqual([])
		expect(payload.signers.map(row => [row.email, row.signerRole, row.signingOrder])).toEqual([
			["chano@example.com", "Signer", 1],
			["luke@example.com", "Signer", 2],
		])
		expect(payload.enp.signingOrder).toBe(3)
		expect(plotDoconchainRoleForGuest({ preSignedDocument: false, signedAt: new Date() })).toBe(
			"Signer"
		)
	})

	it("annotates QuickSign rows from review upload status and gates unconfirmed plot", () => {
		const annotated = annotateGuestsWithReviewSigningStatus(
			[
				{ email: "chanomontesor@gmail.com", signedAt: null },
				{ email: "clienttestaccount@yopmail.com", signedAt: null },
			],
			{
				signingMode: "pre_signed",
				party0Email: "chanomontesor@gmail.com",
				parties: [
					{ partyIndex: 0, signingStatus: "to_sign" as const, email: null },
					{
						partyIndex: 1,
						email: "clienttestaccount@yopmail.com",
						signingStatus: "pre_signed" as const,
					},
				],
			}
		)
		expect(annotated.map(row => [row.email, row.signingStatus])).toEqual([
			["chanomontesor@gmail.com", "to_sign"],
			["clienttestaccount@yopmail.com", "pre_signed"],
		])
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "pre_signed",
				signersConfirmedAt: null,
				uploadPartyCount: 3,
			})
		).toBe(true)
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "pre_signed",
				signersConfirmedAt: new Date(),
				uploadPartyCount: 3,
			})
		).toBe(false)
		expect(
			shouldGateQuicksignGeneratePlotLink({
				signingMode: "live",
				signersConfirmedAt: null,
				uploadPartyCount: 2,
			})
		).toBe(false)
	})
	it("document(245): checked presigned is a Viewer and unchecked parties are left off the plot", () => {
		const uploadParties = [
			{
				partyIndex: 0,
				name: "Luke Client",
				firstName: "Luke",
				lastName: "Client",
				email: "luketest01@yopmail.com",
				role: "client" as const,
				signingStatus: "to_sign" as const,
				signedAt: null,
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
			},
		]
		const planned = planReviewDocumentSigners({
			selectedToSignEmails: ["luketest01@yopmail.com", "clienttestaccount@yopmail.com"],
			presignedViewers: [],
			uploadParties,
			party0Email: "luketest01@yopmail.com",
			enpEmail: "christianenp@yopmail.com",
			signingMode: "pre_signed",
		})
		expect(planned.ok).toBe(true)
		if (!planned.ok) return
		expect(planned.toSign.map(row => row.email)).toEqual(["luketest01@yopmail.com"])
		expect(planned.viewers.map(row => row.email)).toEqual(["clienttestaccount@yopmail.com"])
		expect(planned.toSign.concat(planned.viewers).map(row => row.email)).not.toContain(
			"chanomontesor@gmail.com"
		)
		expect(
			plotDoconchainRoleForGuest({
				preSignedDocument: true,
				signingStatus: "pre_signed" as const,
				signedAt: null,
				signersConfirmed: true,
			})
		).toBe("Viewer")
		expect(
			plotDoconchainRoleForGuest({
				preSignedDocument: true,
				signingStatus: "to_sign" as const,
				signedAt: null,
				signersConfirmed: true,
			})
		).toBe("Signer")
		expect(
			plotDoconchainRoleForGuest({
				preSignedDocument: true,
				signingStatus: "to_sign" as const,
				signedAt: new Date(),
				signersConfirmed: true,
			})
		).toBe("Signer")
		const payload = buildQuicksignDoconchainPlotPayload({
			preSignedDocument: true,
			signersConfirmed: true,
			enp,
			guests: [
				{
					email: "luketest01@yopmail.com",
					firstName: "Luke",
					lastName: "Client",
					role: "principal" as const,
					signingStatus: "to_sign" as const,
					signedAt: null,
				},
				{
					email: "clienttestaccount@yopmail.com",
					firstName: "dasdzxc",
					lastName: "zxczxc",
					role: "principal" as const,
					signingStatus: "pre_signed" as const,
					signedAt: "2026-11-04",
				},
			],
		})
		expect(payload.signers.map(row => [row.email, row.signerRole, row.signingOrder])).toEqual([
			["luketest01@yopmail.com", "Signer", 1],
		])
		expect(payload.viewers.map(row => [row.email, row.signerRole])).toEqual([
			["clienttestaccount@yopmail.com", "Viewer"],
		])
		expect(payload.enp).toMatchObject({
			email: "christianenp@yopmail.com",
			signerRole: "Signer",
			sequence: 1,
			signingOrder: 2,
		})
		expect(payload.orderedLiveEmails).toEqual(["luketest01@yopmail.com"])
	})
})
