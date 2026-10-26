import {
	invalidateEmailMfaPreferenceCache,
	isEmailMfaRequired,
	isEmailMfaRequiredForUser,
} from "@repo/auth/mfa-requirement"

const mockLimit = jest.fn()
const mockWhere = jest.fn(() => ({ limit: mockLimit }))
const mockFrom = jest.fn(() => ({ where: mockWhere }))
const mockSelect = jest.fn(() => ({ from: mockFrom }))

jest.mock("@repo/db/client", () => ({
	createDBClient: jest.fn(() => ({
		select: mockSelect,
	})),
}))

jest.mock("@repo/db/schema", () => ({
	users: {
		id: "id",
		emailMfaEnabled: "emailMfaEnabled",
		platformRole: "platformRole",
	},
}))

jest.mock("drizzle-orm", () => ({
	eq: jest.fn((...args: unknown[]) => args),
}))

describe("isEmailMfaRequiredForUser fallbacks", () => {
	beforeEach(() => {
		jest.clearAllMocks()
		invalidateEmailMfaPreferenceCache()
	})

	it("treats a missing user row as MFA off", async () => {
		mockLimit.mockResolvedValueOnce([])
		await expect(isEmailMfaRequiredForUser("missing-user")).resolves.toBe(false)
	})

	it("returns the stored preference when present", async () => {
		mockLimit.mockResolvedValueOnce([{ enabled: true }])
		await expect(isEmailMfaRequiredForUser("user-on")).resolves.toBe(true)

		invalidateEmailMfaPreferenceCache("user-on")
		mockLimit.mockResolvedValueOnce([{ enabled: false }])
		await expect(isEmailMfaRequiredForUser("user-off")).resolves.toBe(false)
	})

	it("never requires MFA for secretaries even when the preference is on", async () => {
		mockLimit.mockResolvedValueOnce([{ enabled: true, platformRole: "secretary" }])
		await expect(isEmailMfaRequiredForUser("secretary-1")).resolves.toBe(false)

		mockLimit.mockResolvedValueOnce([{ enabled: true, platformRole: "none" }])
		await expect(isEmailMfaRequiredForUser("enp-1")).resolves.toBe(true)
	})

	it("never requires MFA for admins, including enterprise admins, even when the preference is on", async () => {
		mockLimit.mockResolvedValueOnce([{ enabled: true, platformRole: "super_admin" }])
		await expect(isEmailMfaRequiredForUser("super-admin-1")).resolves.toBe(false)

		mockLimit.mockResolvedValueOnce([{ enabled: true, platformRole: "admin" }])
		await expect(isEmailMfaRequiredForUser("admin-1")).resolves.toBe(false)

		mockLimit.mockResolvedValueOnce([{ enabled: true, platformRole: "sub_org_admin" }])
		await expect(isEmailMfaRequiredForUser("sub-org-admin-1")).resolves.toBe(false)
	})

	it("fails open to MFA off when the DB read throws", async () => {
		mockSelect.mockImplementationOnce(() => {
			throw new Error("db down")
		})
		await expect(isEmailMfaRequiredForUser("user-error")).resolves.toBe(false)
	})

	it("deprecated isEmailMfaRequired returns false (no global gate)", async () => {
		await expect(isEmailMfaRequired()).resolves.toBe(false)
	})
})
