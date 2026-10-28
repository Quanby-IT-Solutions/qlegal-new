import { describe, expect, it } from "vitest"

import { resolveLockedEnpFromSearchParams } from "./enp-client-invite-target"

describe("resolveLockedEnpFromSearchParams", () => {
	it("treats a directory or firm pick as a client-selected ENP", () => {
		const resolved = resolveLockedEnpFromSearchParams(
			new URLSearchParams({ enpId: "enp-1", enpName: "Atty. Reyes" })
		)
		expect(resolved).toEqual({
			enpId: "enp-1",
			enpDisplayName: "Atty. Reyes",
			source: "directory",
		})
	})

	it("keeps an invite link distinct from a directory pick", () => {
		const resolved = resolveLockedEnpFromSearchParams(
			new URLSearchParams({
				enpId: "enp-1",
				enpName: "Atty. Reyes",
				enpInviteToken: "invite-token",
			})
		)
		expect(resolved?.source).toBe("invite")
		expect(resolved?.inviteToken).toBe("invite-token")
	})
})
