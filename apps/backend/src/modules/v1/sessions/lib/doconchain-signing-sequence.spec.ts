import {
	buildDoconchainSignerSequences,
	enpDoconchainSequence,
	viewerDoconchainSequence,
} from "./doconchain-signing-sequence"

describe("buildDoconchainSignerSequences", () => {
	it("puts live signers before the ENP", () => {
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: ["principal-a", "witness-b"],
			enpUserId: "enp-1",
		})
		expect(sequences.get("principal-a")).toBe(1)
		expect(sequences.get("witness-b")).toBe(2)
		expect(sequences.get("enp-1")).toBe(3)
		expect(enpDoconchainSequence(sequences, "enp-1")).toBe(3)
		expect(viewerDoconchainSequence(3)).toBe(4)
	})

	it("skips duplicate live ids and ENP in the live list", () => {
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: ["principal-a", "enp-1", "principal-a", "principal-b"],
			enpUserId: "enp-1",
		})
		expect([...sequences.entries()]).toEqual([
			["principal-a", 1],
			["principal-b", 2],
			["enp-1", 3],
		])
	})

	it("still assigns ENP sequence 1 when nobody else signs live", () => {
		const sequences = buildDoconchainSignerSequences({
			liveSignerUserIdsInOrder: [],
			enpUserId: "enp-1",
		})
		expect(sequences.get("enp-1")).toBe(1)
		expect(viewerDoconchainSequence(1)).toBe(2)
	})
})
