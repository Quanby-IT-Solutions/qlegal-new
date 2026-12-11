import {
	currentMeetingRosterTurnIds,
	currentTurnSignerIds,
	effectiveSigningTurnRows,
	isSignerTurn,
	type SigningTurnRow,
} from "./meeting-signing-turn"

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

	it("holds the ENP while any non-notary is unsigned, even when the ENP is ordered first", () => {
		const rows: SigningTurnRow[] = [
			{ signerUserId: "enp", signingOrder: 1, status: "pending", signerRole: "notary" },
			{ signerUserId: "maria", signingOrder: 2, status: "pending", signerRole: "principal" },
		]
		expect(currentMeetingRosterTurnIds(rows)).toEqual(["maria"])
		expect(
			currentMeetingRosterTurnIds([
				{ signerUserId: "enp", signingOrder: 1, status: "pending", signerRole: "notary" },
				{ signerUserId: "maria", signingOrder: 2, status: "signed", signerRole: "principal" },
			])
		).toEqual(["enp"])
	})

	it("keeps same-order non-notaries current together and still withholds the ENP", () => {
		const rows: SigningTurnRow[] = [
			{ signerUserId: "maria", signingOrder: 1, status: "pending", signerRole: "principal" },
			{ signerUserId: "juan", signingOrder: 1, status: "pending", signerRole: "witness" },
			{ signerUserId: "enp", signingOrder: 1, status: "pending", signerRole: "notary" },
		]
		expect(currentMeetingRosterTurnIds(rows)).toEqual(["maria", "juan"])
	})

	it("does not let pending pre_signed MSR rows block the ENP once treated as signed", () => {
		const rows: SigningTurnRow[] = [
			{ signerUserId: "john", signingOrder: 1, status: "pending", signerRole: "principal" },
			{ signerUserId: "maria", signingOrder: 2, status: "pending", signerRole: "principal" },
			{ signerUserId: "enp", signingOrder: 3, status: "pending", signerRole: "notary" },
		]
		const effective = effectiveSigningTurnRows(rows, new Set(["john", "maria"]))
		expect(currentMeetingRosterTurnIds(rows)).toEqual(["john"])
		expect(currentMeetingRosterTurnIds(effective)).toEqual(["enp"])
		expect(isSignerTurn(effective, "enp")).toBe(true)
		expect(isSignerTurn(rows, "enp")).toBe(false)
	})

	it("still holds the ENP for live to_sign parties while pre_signed peers are overlaid", () => {
		const rows: SigningTurnRow[] = [
			{ signerUserId: "presigned", signingOrder: 1, status: "pending", signerRole: "principal" },
			{ signerUserId: "live", signingOrder: 2, status: "pending", signerRole: "witness" },
			{ signerUserId: "enp", signingOrder: 3, status: "pending", signerRole: "notary" },
		]
		const effective = effectiveSigningTurnRows(rows, new Set(["presigned"]))
		expect(currentMeetingRosterTurnIds(effective)).toEqual(["live"])
		expect(isSignerTurn(effective, "enp")).toBe(false)
		expect(isSignerTurn(effective, "live")).toBe(true)
	})
})
