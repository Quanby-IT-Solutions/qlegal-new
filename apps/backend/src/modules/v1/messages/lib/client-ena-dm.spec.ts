import { isClientEnaDmPair, type DmParticipantKind } from "./client-ena-dm"

describe("isClientEnaDmPair", () => {
	const cases: Array<[DmParticipantKind, DmParticipantKind, boolean]> = [
		["client", "ena", true],
		["ena", "client", true],
		["client", "enp", false],
		["enp", "ena", false],
		["enp", "client", false],
		["ena", "ena", false],
		["client", "client", false],
		["client", "other", false],
		["other", "ena", false],
	]

	it.each(cases)("%s ↔ %s => %s", (a, b, expected) => {
		expect(isClientEnaDmPair(a, b)).toBe(expected)
	})
})
