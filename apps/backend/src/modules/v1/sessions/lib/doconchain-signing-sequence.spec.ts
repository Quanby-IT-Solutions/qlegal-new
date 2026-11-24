import {
	buildDoconchainSignerSequences,
	enpDoconchainSequence,
	viewerDoconchainSequence,
} from "./doconchain-signing-sequence"

describe("buildDoconchainSignerSequences", () => {
	it("keeps every live signer and the ENP on sequence 1 (no Next Group)", () => {
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: ["principal-a", "witness-b"],
			enpUserId: "enp-1",
		})
		expect(sequences.get("principal-a")).toBe(1)
		expect(sequences.get("witness-b")).toBe(1)
		expect(sequences.get("enp-1")).toBe(1)
		expect(enpDoconchainSequence(sequences, "enp-1")).toBe(1)
		expect(viewerDoconchainSequence(1)).toBe(1)
	})

	it("skips duplicate live ids and ENP in the live list", () => {
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: ["principal-a", "enp-1", "principal-a", "principal-b"],
			enpUserId: "enp-1",
		})
		expect([...sequences.entries()]).toEqual([
			["principal-a", 1],
			["principal-b", 1],
			["enp-1", 1],
		])
	})

	it("assigns ENP sequence 1 when nobody else signs live", () => {
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: [],
			enpUserId: "enp-1",
		})
		expect(sequences.get("enp-1")).toBe(1)
		expect(viewerDoconchainSequence(1)).toBe(1)
	})
})
