import { currentTurnSignerIds, isSignerTurn, type SigningTurnRow } from "./meeting-signing-turn"

const row = (signerUserId: string, signingOrder: number, status = "pending"): SigningTurnRow => ({
	signerUserId,
	signingOrder,
	status,
})

describe("meeting signing turn", () => {
	it("makes only the lowest unsigned order current", () => {
		const rows = [row("maria", 1), row("juan", 2), row("notary", 3)]
		expect(currentTurnSignerIds(rows)).toEqual(["maria"])
		expect(isSignerTurn(rows, "maria")).toBe(true)
		expect(isSignerTurn(rows, "juan")).toBe(false)
		expect(isSignerTurn(rows, "notary")).toBe(false)
	})

	it("advances to the next order once the earlier signer has signed", () => {
		const rows = [row("maria", 1, "signed"), row("juan", 2), row("notary", 3)]
		expect(currentTurnSignerIds(rows)).toEqual(["juan"])
		expect(isSignerTurn(rows, "maria")).toBe(false)
	})

	it("treats signers who share an order as current together", () => {
		const rows = [row("a", 1), row("b", 1), row("c", 2)]
		expect(currentTurnSignerIds(rows)).toEqual(["a", "b"])
		expect(currentTurnSignerIds([row("a", 1, "signed"), row("b", 1), row("c", 2)])).toEqual(["b"])
	})

	it("is not order dependent and ignores unknown signers", () => {
		const rows = [row("notary", 3), row("maria", 1), row("juan", 2)]
		expect(currentTurnSignerIds(rows)).toEqual(["maria"])
		expect(isSignerTurn(rows, "stranger")).toBe(false)
	})

	it("has nobody current once everyone has signed", () => {
		expect(currentTurnSignerIds([row("a", 1, "signed"), row("b", 2, "signed")])).toEqual([])
	})
})
