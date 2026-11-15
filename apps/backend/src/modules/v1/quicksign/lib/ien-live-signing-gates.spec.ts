import {
	areIenLiveNonNotaryPartiesComplete,
	ienLivePartySignersFromQuicksign,
	listPendingIenLivePartySigners,
} from "./ien-live-signing-gates"

describe("ien-live-signing-gates", () => {
	const sessionEnpEmail = "enp@example.com"

	it("treats witnesses as required parties", () => {
		const parties = ienLivePartySignersFromQuicksign(
			[
				{ email: "client@example.com", role: "principal", signedAt: new Date() },
				{ email: "witness@example.com", role: "witness", signedAt: null },
				{ email: sessionEnpEmail, role: "notary", signedAt: null },
			],
			sessionEnpEmail
		)
		expect(parties.map(p => p.email)).toEqual(["client@example.com", "witness@example.com"])
	})

	it("blocks completion when witness is unsigned on DocOnChain", () => {
		const pending = listPendingIenLivePartySigners({
			partySigners: [
				{ email: "client@example.com", role: "principal", signedAt: new Date() },
				{ email: "witness@example.com", role: "witness", signedAt: null },
			],
			meetingRows: [
				{
					signerRole: "principal",
					status: "signed",
					signerEmail: "client@example.com",
				},
			],
			dcSigners: [
				{ email: "client@example.com", status: "SIGNED", signedAt: new Date().toISOString() },
				{ email: "witness@example.com", status: "PENDING", signedAt: null },
			],
		})
		expect(pending).toHaveLength(1)
		expect(pending[0]?.email).toBe("witness@example.com")
		expect(
			areIenLiveNonNotaryPartiesComplete({
				partySigners: [
					{ email: "client@example.com", role: "principal", signedAt: new Date() },
					{ email: "witness@example.com", role: "witness", signedAt: null },
				],
				meetingRows: [
					{
						signerRole: "principal",
						status: "signed",
						signerEmail: "client@example.com",
					},
				],
				dcSigners: [
					{ email: "client@example.com", status: "SIGNED", signedAt: new Date().toISOString() },
					{ email: "witness@example.com", status: "PENDING", signedAt: null },
				],
			})
		).toBe(false)
	})

	it("allows ENP when all parties finished", () => {
		expect(
			areIenLiveNonNotaryPartiesComplete({
				partySigners: [
					{ email: "client@example.com", role: "principal", signedAt: new Date() },
					{ email: "witness@example.com", role: "witness", signedAt: new Date() },
				],
				meetingRows: [
					{
						signerRole: "principal",
						status: "signed",
						signerEmail: "client@example.com",
					},
					{
						signerRole: "witness",
						status: "signed",
						signerEmail: "witness@example.com",
					},
				],
			})
		).toBe(true)
	})
	it("blocks the ENP until selected signers dgfg and luke have signed, even if chano is a viewer", () => {
		const partySigners = ienLivePartySignersFromQuicksign(
			[
				{ email: "clienttestaccount@yopmail.com", role: "principal", signedAt: null },
				{ email: "luketest01@yopmail.com", role: "principal", signedAt: null },
				{ email: "chanomontesor@gmail.com", role: "principal", signedAt: new Date("2026-11-01") },
				{ email: "christianenp@yopmail.com", role: "notary", signedAt: null },
			],
			"christianenp@yopmail.com"
		)
		const pending = listPendingIenLivePartySigners({
			partySigners,
			meetingRows: [
				{ signerRole: "principal", status: "signed", signerEmail: "chanomontesor@gmail.com" },
			],
		})
		expect(pending.map(row => row.email)).toEqual([
			"clienttestaccount@yopmail.com",
			"luketest01@yopmail.com",
		])
	})
})
