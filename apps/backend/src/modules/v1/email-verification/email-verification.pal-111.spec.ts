import { createHash } from "node:crypto"
import { readFileSync } from "node:fs"
import { join } from "node:path"

import { syncGlobalProfileEmailVerified } from "@/common/database/sync-global-profile-email-verified"

const read = (...p: string[]) =>
	readFileSync(join(__dirname, "..", "..", "..", ...p), "utf8").replace(/\r\n/g, "\n")

describe("PAL-111 global profile email_verified sync", () => {
	it("helper updates global_profiles with the given flag through users.global_profile_id", async () => {
		const where = jest.fn().mockResolvedValue(undefined)
		const set = jest.fn(() => ({ where }))
		const update = jest.fn(() => ({ set }))
		const now = new Date("2026-10-13T00:00:00Z")

		await syncGlobalProfileEmailVerified({ update }, "user-1", true, now)

		expect(update).toHaveBeenCalledTimes(1)
		expect(set).toHaveBeenCalledWith({ emailVerified: true, updatedAt: now })
		expect(where).toHaveBeenCalledTimes(1)
	})

	it("/email/verification/verify writes users and global_profiles in the same transaction", () => {
		const src = read("modules", "v1", "email-verification", "email-verification.service.ts")
		const tx = src.slice(src.indexOf("await db.transaction"))
		expect(tx).toContain(".update(users)")
		expect(tx).toContain("syncGlobalProfileEmailVerified(tx, opts.userId, true, now)")
		expect(tx.indexOf(".update(users)")).toBeLessThan(
			tx.indexOf("syncGlobalProfileEmailVerified(tx")
		)
	})

	it("GET /profile/me Google auto-verify mirrors onto the global profile", () => {
		const src = read("modules", "v1", "auth-profile", "auth-profile.service.ts")
		expect(src).toContain("syncGlobalProfileEmailVerified(db, userId, true)")
	})

	it("leaves the global EmailVerifiedGuard byte-identical", () => {
		const bytes = readFileSync(
			join(__dirname, "..", "..", "..", "shared", "guards", "email-verified.guard.ts")
		)
		expect(createHash("sha256").update(bytes).digest("hex")).toBe("679cd3a8111a0650845558ca6d2d2e1bfb3bd24649f206d202d9a82f41b437e1")
	})
})
