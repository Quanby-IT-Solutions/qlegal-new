import {
	hashSignerInviteToken,
	mintSignerInviteToken,
	signerInviteTokenMatches,
	type SignerInviteBinding,
} from "./signer-invite-token"

const issuedAt = new Date("2026-11-17T10:00:00.000Z")

function binding(overrides: Partial<SignerInviteBinding> = {}): SignerInviteBinding {
	return {
		recipientId: "slot-1",
		projectId: "project-1",
		email: "principal@example.com",
		accessGeneration: 1,
		...overrides,
	}
}

describe("signer invite tokens", () => {
	it("never returns the secret in the stored hash", () => {
		const invite = mintSignerInviteToken(binding(), issuedAt)
		expect(invite.token).toHaveLength(43)
		expect(invite.hash).toMatch(/^[0-9a-f]{64}$/)
		expect(invite.hash).not.toContain(invite.token)
		expect(invite.issuedAt).toBe(issuedAt)
	})

	it("mints a different secret every time", () => {
		const first = mintSignerInviteToken(binding(), issuedAt)
		const second = mintSignerInviteToken(binding(), issuedAt)
		expect(first.token).not.toBe(second.token)
		expect(first.hash).not.toBe(second.hash)
	})

	it("verifies the current invite for its own binding", () => {
		const invite = mintSignerInviteToken(binding(), issuedAt)
		expect(signerInviteTokenMatches(binding(), invite.token, invite.hash)).toBe(true)
	})

	it("refuses a token issued before the correction, because the generation is bound", () => {
		const old = mintSignerInviteToken(binding({ accessGeneration: 1 }), issuedAt)
		// The correction bumped the slot to generation 2 and replaced the stored hash.
		const current = mintSignerInviteToken(
			binding({ accessGeneration: 2, email: "principal@example.com" }),
			issuedAt
		)
		expect(
			signerInviteTokenMatches(binding({ accessGeneration: 2 }), old.token, current.hash)
		).toBe(false)
		// Even replaying the old hash alongside the old token fails on the current generation.
		expect(signerInviteTokenMatches(binding({ accessGeneration: 2 }), old.token, old.hash)).toBe(
			false
		)
	})

	it("refuses the same secret under a different recipient, project or address", () => {
		const invite = mintSignerInviteToken(binding(), issuedAt)
		expect(
			signerInviteTokenMatches(binding({ recipientId: "slot-2" }), invite.token, invite.hash)
		).toBe(false)
		expect(
			signerInviteTokenMatches(binding({ projectId: "project-2" }), invite.token, invite.hash)
		).toBe(false)
		expect(
			signerInviteTokenMatches(
				binding({ email: "principal1@example.com" }),
				invite.token,
				invite.hash
			)
		).toBe(false)
	})

	it("treats an absent token or an unissued slot as no access", () => {
		const invite = mintSignerInviteToken(binding(), issuedAt)
		expect(signerInviteTokenMatches(binding(), null, invite.hash)).toBe(false)
		expect(signerInviteTokenMatches(binding(), "", invite.hash)).toBe(false)
		expect(signerInviteTokenMatches(binding(), invite.token, null)).toBe(false)
		expect(signerInviteTokenMatches(binding(), invite.token, "")).toBe(false)
	})

	it("refuses a malformed stored hash instead of throwing on a length mismatch", () => {
		const invite = mintSignerInviteToken(binding(), issuedAt)
		expect(signerInviteTokenMatches(binding(), invite.token, "short")).toBe(false)
	})

	it("cannot be forged by shifting text across the bound fields", () => {
		// "slot-1" + "project-1" must not hash the same as "slot" + "1project-1".
		const left = hashSignerInviteToken(
			binding({ recipientId: "slot-1", projectId: "project-1" }),
			"secret"
		)
		const right = hashSignerInviteToken(
			binding({ recipientId: "slot", projectId: "1project-1" }),
			"secret"
		)
		expect(left).not.toBe(right)
	})
})
