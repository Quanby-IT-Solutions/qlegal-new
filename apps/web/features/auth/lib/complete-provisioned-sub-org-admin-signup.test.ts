import { beforeEach, describe, expect, it, vi } from "vitest"

import { completeProvisionedSubOrgAdminSignup } from "./complete-provisioned-sub-org-admin-signup"

const mocks = vi.hoisted(() => ({
	completeSignup: vi.fn(),
	signInEmail: vi.fn(),
}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		subOrgAdminInvite: {
			completeSignup: mocks.completeSignup,
		},
	},
}))

vi.mock("@/services/better-auth/auth-client", () => ({
	authClient: {
		signIn: {
			email: mocks.signInEmail,
		},
	},
}))

describe("completeProvisionedSubOrgAdminSignup", () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it("returns false when the error is not already-exists", async () => {
		const ok = await completeProvisionedSubOrgAdminSignup({
			email: "maria@firm.ph",
			password: "password1",
			name: "Maria",
			signUpError: { message: "Network error" },
		})
		expect(ok).toBe(false)
		expect(mocks.completeSignup).not.toHaveBeenCalled()
	})

	it("sets the password and signs in for a provisioned sub-org admin", async () => {
		mocks.completeSignup.mockResolvedValue({ ok: true, message: "Password set" })
		mocks.signInEmail.mockResolvedValue({ data: { user: { id: "u1" } }, error: null })

		const ok = await completeProvisionedSubOrgAdminSignup({
			email: "maria@firm.ph",
			password: "password1",
			name: "Maria",
			inviteToken: "invite-token-1",
			signUpError: { message: "User already exists. Use another email." },
		})

		expect(ok).toBe(true)
		expect(mocks.completeSignup).toHaveBeenCalledWith({
			token: "invite-token-1",
			email: "maria@firm.ph",
			password: "password1",
			name: "Maria",
		})
		expect(mocks.signInEmail).toHaveBeenCalledWith({
			email: "maria@firm.ph",
			password: "password1",
		})
	})

	it("returns false when completeSignup is not applicable", async () => {
		mocks.completeSignup.mockRejectedValue(new Error("No pending account"))
		const ok = await completeProvisionedSubOrgAdminSignup({
			email: "other@example.com",
			password: "password1",
			name: "Other",
			inviteToken: "invite-token-1",
			signUpError: { code: "USER_ALREADY_EXISTS" },
		})
		expect(ok).toBe(false)
		expect(mocks.signInEmail).not.toHaveBeenCalled()
	})

	it("T-009 M-A: never calls completeSignup without the emailed invite token", async () => {
		const ok = await completeProvisionedSubOrgAdminSignup({
			email: "maria@firm.ph",
			password: "password1",
			name: "Maria",
			signUpError: { code: "USER_ALREADY_EXISTS" },
		})
		expect(ok).toBe(false)
		expect(mocks.completeSignup).not.toHaveBeenCalled()
		expect(mocks.signInEmail).not.toHaveBeenCalled()
	})
})
