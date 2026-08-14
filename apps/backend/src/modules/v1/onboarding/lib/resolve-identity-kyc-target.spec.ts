import { identityKycRequiresToken, resolveIdentityKycTarget } from "./resolve-identity-kyc-target"

function client(overrides: Record<string, unknown> = {}) {
	return {
		userId: "u1",
		firstName: "A",
		lastName: "B",
		...overrides,
	} as never
}

function incompleteEnp(overrides: Record<string, unknown> = {}) {
	return {
		userId: "u1",
		firstName: "",
		lastName: "",
		phoneE164: null,
		courseCompletedAt: null,
		certificateStatus: "none",
		...overrides,
	} as never
}

function completeEnp(overrides: Record<string, unknown> = {}) {
	return {
		userId: "u1",
		firstName: "Notary",
		lastName: "Public",
		phoneE164: "+639171234567",
		courseCompletedAt: new Date("2026-01-01"),
		certificateStatus: "approved",
		...overrides,
	} as never
}

describe("resolveIdentityKycTarget", () => {
	it("targets client for dual-profile users still on the client app role", () => {
		expect(resolveIdentityKycTarget("none", incompleteEnp(), client())).toBe("client")
		expect(identityKycRequiresToken("client")).toBe(false)
	})

	it("targets enp and requires tokens once ENP onboarding is complete", () => {
		expect(resolveIdentityKycTarget("none", completeEnp(), client())).toBe("enp")
		expect(identityKycRequiresToken("enp")).toBe(true)
	})

	it("targets client for client-only accounts", () => {
		expect(resolveIdentityKycTarget("none", undefined, client())).toBe("client")
		expect(identityKycRequiresToken("client")).toBe(false)
	})
})
