import {
	directoryPresenceWorkspaceId,
	ENP_ONLINE_TTL_MS,
	isEnpOnline,
	isOnlineInWorkspace,
	presenceWorkspaceToStamp,
	workspacePresenceIdToClearOnSwitch,
} from "./enp-presence"

describe("isEnpOnline", () => {
	const now = Date.parse("2026-09-20T05:00:00.000Z")

	it("returns false when lastSeenAt is missing", () => {
		expect(isEnpOnline(null, now)).toBe(false)
		expect(isEnpOnline(undefined, now)).toBe(false)
	})

	it("returns true when within TTL", () => {
		expect(isEnpOnline(new Date(now - ENP_ONLINE_TTL_MS + 1_000), now)).toBe(true)
		expect(isEnpOnline(new Date(now).toISOString(), now)).toBe(true)
	})

	it("returns false when older than TTL", () => {
		expect(isEnpOnline(new Date(now - ENP_ONLINE_TTL_MS - 1), now)).toBe(false)
	})
})

describe("presenceWorkspaceToStamp", () => {
	it("stamps the ENP personal org, not the client profile org", () => {
		expect(
			presenceWorkspaceToStamp({
				activeContext: "personal",
				activeSubOrgId: "client-personal",
				enpSubOrgId: "enp-personal",
				firmSubOrgId: null,
			})
		).toBe("enp-personal")
	})

	it("stamps the firm while that workspace is active", () => {
		expect(
			presenceWorkspaceToStamp({
				activeContext: "firm",
				activeSubOrgId: "firm-1",
				enpSubOrgId: "enp-personal",
				firmSubOrgId: "firm-1",
			})
		).toBe("firm-1")
	})

	it("stamps the ENP profile org even when that org is a legacy firm", () => {
		expect(
			presenceWorkspaceToStamp({
				activeContext: "personal",
				activeSubOrgId: "client-personal",
				enpSubOrgId: "legacy-firm",
				firmSubOrgId: "legacy-firm",
			})
		).toBe("legacy-firm")
	})
})

describe("isOnlineInWorkspace", () => {
	const now = Date.parse("2026-09-20T05:00:00.000Z")

	it("treats a matching live socket as online when the DB row is stale", () => {
		const stale = new Date(now - ENP_ONLINE_TTL_MS - 60_000)
		expect(isOnlineInWorkspace(stale, "enp-personal", "enp-personal", now)).toBe(true)
	})

	it("stays offline when the live socket is in a different workspace", () => {
		const stale = new Date(now - ENP_ONLINE_TTL_MS - 60_000)
		expect(isOnlineInWorkspace(stale, "firm-1", "enp-personal", now)).toBe(false)
		expect(isOnlineInWorkspace(null, null, "enp-personal", now)).toBe(false)
	})

	it("stays online from a fresh heartbeat without a live socket", () => {
		expect(isOnlineInWorkspace(new Date(now), null, "enp-personal", now)).toBe(true)
	})
})

describe("directoryPresenceWorkspaceId", () => {
	it("uses firm id when the viewer is firm-scoped", () => {
		expect(directoryPresenceWorkspaceId("firm-1", "personal-1")).toBe("firm-1")
	})

	it("uses ENP personal workspace for marketplace / personal viewers", () => {
		expect(directoryPresenceWorkspaceId(null, "personal-1")).toBe("personal-1")
		expect(directoryPresenceWorkspaceId("  ", "personal-1")).toBe("personal-1")
	})
})

describe("workspacePresenceIdToClearOnSwitch", () => {
	it("clears the previous workspace when switching contexts", () => {
		expect(workspacePresenceIdToClearOnSwitch("personal-1", "firm-1")).toBe("personal-1")
		expect(workspacePresenceIdToClearOnSwitch("firm-1", "personal-1")).toBe("firm-1")
	})

	it("does nothing when the active workspace is unchanged", () => {
		expect(workspacePresenceIdToClearOnSwitch("personal-1", "personal-1")).toBeNull()
		expect(workspacePresenceIdToClearOnSwitch(null, "firm-1")).toBeNull()
	})
})

describe("directory firm vs personal online", () => {
	const now = Date.parse("2026-09-21T00:00:00.000Z")
	const fresh = new Date(now - 30_000)
	const stale = new Date(now - ENP_ONLINE_TTL_MS - 60_000)

	it("is online only for the workspace with a fresh presence row", () => {
		const firmWorkspace = directoryPresenceWorkspaceId("firm-1", "personal-1")
		const personalWorkspace = directoryPresenceWorkspaceId(null, "personal-1")

		const presenceByWorkspace = new Map([
			["firm-1", fresh],
			["personal-1", stale],
		])

		expect(isEnpOnline(presenceByWorkspace.get(firmWorkspace), now)).toBe(true)
		expect(isEnpOnline(presenceByWorkspace.get(personalWorkspace), now)).toBe(false)

		presenceByWorkspace.set("firm-1", stale)
		presenceByWorkspace.set("personal-1", fresh)

		expect(isEnpOnline(presenceByWorkspace.get(firmWorkspace), now)).toBe(false)
		expect(isEnpOnline(presenceByWorkspace.get(personalWorkspace), now)).toBe(true)
	})
})
