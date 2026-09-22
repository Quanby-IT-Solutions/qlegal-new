import { isClientEnaDmPair, type DmParticipantKind } from "./client-ena-dm"

describe("isClientEnaDmPair", () => {
	const cases: Array<[DmParticipantKind, DmParticipantKind, boolean]> = [
		["client", "ena", true],
		["ena", "client", true],
		["client", "tech", false],
		["tech", "client", false],
		["client", "enp", false],
		["enp", "ena", false],
		["enp", "tech", false],
		["enp", "client", false],
		["ena", "ena", false],
		["ena", "tech", false],
		["client", "client", false],
		["client", "sales", false],
		["sales", "client", false],
		["enp", "sales", false],
		["sales", "ena", false],
		["client", "other", false],
		["other", "ena", false],
	]

	it.each(cases)("%s ↔ %s => %s", (a, b, expected) => {
		expect(isClientEnaDmPair(a, b)).toBe(expected)
	})
})
