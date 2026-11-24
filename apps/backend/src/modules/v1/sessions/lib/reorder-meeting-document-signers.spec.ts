import { computePendingSignerReorder } from "./reorder-meeting-document-signers"

describe("computePendingSignerReorder", () => {
	const rows = [
		{
			id: "s1",
			signerUserId: "u1",
			signerRole: "principal",
			status: "signed",
			signingOrder: 1,
		},
		{
			id: "s2",
			signerUserId: "u2",
			signerRole: "principal",
			status: "pending",
			signingOrder: 2,
		},
		{
			id: "s3",
			signerUserId: "u3",
			signerRole: "principal",
			status: "pending",
			signingOrder: 3,
		},
		{
			id: "s4",
			signerUserId: "u4",
			signerRole: "principal",
			status: "pending",
			signingOrder: 4,
		},
		{
			id: "enp",
			signerUserId: "enp-1",
			signerRole: "notary",
			status: "pending",
			signingOrder: 5,
		},
	]

	it("reorders pending signers and keeps signed + notary fixed", () => {
		const result = computePendingSignerReorder({
			rows,
			pendingSignerUserIds: ["u4", "u2", "u3"],
		})
		expect(result.ok).toBe(true)
		if (!result.ok) return
		expect(result.updates).toEqual([
			{ id: "s4", signingOrder: 2 },
			{ id: "s2", signingOrder: 3 },
			{ id: "s3", signingOrder: 4 },
		])
	})

	it("rejects when a signed signer is included in the pending list", () => {
		const result = computePendingSignerReorder({
			rows,
			pendingSignerUserIds: ["u1", "u2", "u3"],
		})
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.message).toMatch(/permutation/i)
	})

	it("rejects missing or extra pending ids", () => {
		expect(
			computePendingSignerReorder({
				rows,
				pendingSignerUserIds: ["u2", "u3"],
			}).ok
		).toBe(false)
		expect(
			computePendingSignerReorder({
				rows,
				pendingSignerUserIds: ["u2", "u3", "u4", "extra"],
			}).ok
		).toBe(false)
	})

	it("keeps hybrid uploader first among pending", () => {
		const result = computePendingSignerReorder({
			rows,
			pendingSignerUserIds: ["u3", "u2", "u4"],
			sessionMode: "hybrid",
			clientUserId: "u2",
		})
		expect(result.ok).toBe(false)
		if (result.ok) return
		expect(result.message).toMatch(/uploader/i)

		const ok = computePendingSignerReorder({
			rows,
			pendingSignerUserIds: ["u2", "u4", "u3"],
			sessionMode: "hybrid",
			clientUserId: "u2",
		})
		expect(ok.ok).toBe(true)
	})

	it("returns no updates when order is unchanged", () => {
		const result = computePendingSignerReorder({
			rows,
			pendingSignerUserIds: ["u2", "u3", "u4"],
		})
		expect(result).toEqual({ ok: true, updates: [] })
	})

	it("rejects when nothing is pending", () => {
		const result = computePendingSignerReorder({
			rows: [
				{
					id: "s1",
					signerUserId: "u1",
					signerRole: "principal",
					status: "signed",
					signingOrder: 1,
				},
				{
					id: "enp",
					signerUserId: "enp-1",
					signerRole: "notary",
					status: "pending",
					signingOrder: 2,
				},
			],
			pendingSignerUserIds: ["u1"],
		})
		expect(result.ok).toBe(false)
	})
})
