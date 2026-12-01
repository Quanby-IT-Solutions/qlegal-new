import { afterEach, beforeEach, describe, expect, it } from "vitest"

import {
	effectiveLockedEnpForUpload,
	ENP_CLIENT_INVITE_STORAGE_KEY,
	resolveLockedEnpFromSearchParams,
	stripLockedEnpSearchParams,
	writeEnpClientInviteTarget,
} from "./enp-client-invite-target"

describe("resolveLockedEnpFromSearchParams", () => {
	beforeEach(() => {
		sessionStorage.clear()
	})

	afterEach(() => {
		sessionStorage.clear()
	})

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

	it("ignores a stale sessionStorage lock when the URL has no ENP params", () => {
		writeEnpClientInviteTarget({
			enpId: "stale-enp",
			enpDisplayName: "Atty. Stale",
			inviteToken: "old-invite",
		})
		expect(sessionStorage.getItem(ENP_CLIENT_INVITE_STORAGE_KEY)).not.toBeNull()
		expect(resolveLockedEnpFromSearchParams(new URLSearchParams())).toBeNull()
		expect(
			resolveLockedEnpFromSearchParams(new URLSearchParams({ purpose: "notarization" }))
		).toBeNull()
	})
})

describe("effectiveLockedEnpForUpload", () => {
	const mikko = { id: "mikko-1", displayName: "Atty. MIKKO GABRIEL VALENDEZ" }
	const firmEnp = { id: "jamer-1", displayName: "Atty. Jamer" }

	it("keeps the lock for non-firm clients", () => {
		expect(
			effectiveLockedEnpForUpload({
				lockedEnp: mikko,
				isFirmClient: false,
				firmNotaryIds: null,
			})
		).toEqual(mikko)
	})

	it("hides the lock for firm clients until the firm directory loads", () => {
		expect(
			effectiveLockedEnpForUpload({
				lockedEnp: mikko,
				isFirmClient: true,
				firmNotaryIds: null,
			})
		).toBeNull()
	})

	it("drops a non-firm lock for firm clients", () => {
		expect(
			effectiveLockedEnpForUpload({
				lockedEnp: mikko,
				isFirmClient: true,
				firmNotaryIds: new Set(["jamer-1"]),
			})
		).toBeNull()
	})

	it("keeps a firm notary lock for firm clients", () => {
		expect(
			effectiveLockedEnpForUpload({
				lockedEnp: firmEnp,
				isFirmClient: true,
				firmNotaryIds: new Set(["jamer-1"]),
			})
		).toEqual(firmEnp)
	})
})

describe("stripLockedEnpSearchParams", () => {
	it("removes enp lock params and keeps the rest", () => {
		const next = stripLockedEnpSearchParams(
			new URLSearchParams({
				enpId: "mikko-1",
				enpName: "Atty. Mikko",
				enpInviteToken: "tok",
				purpose: "notarization",
			})
		)
		expect(next.get("enpId")).toBeNull()
		expect(next.get("enpName")).toBeNull()
		expect(next.get("enpInviteToken")).toBeNull()
		expect(next.get("purpose")).toBe("notarization")
	})
})
