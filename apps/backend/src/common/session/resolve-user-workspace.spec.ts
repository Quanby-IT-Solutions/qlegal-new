import { readFileSync } from "node:fs"
import { join } from "node:path"

import { effectiveFirmIdForWorkspace, type ResolvedWorkspace } from "./resolve-user-workspace"

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn(), insert: jest.fn(), update: jest.fn() },
}))

describe("effectiveFirmIdForWorkspace", () => {
	const base: ResolvedWorkspace = {
		activeContext: "personal" as const,
		activeSubOrgId: "personal-1",
		personalSubOrgId: "personal-1",
		firmSubOrgId: "firm-1",
		availableContexts: {
			personal: true,
			firm: { subOrgId: "firm-1", name: "Acme Law" },
		},
	}

	it("returns null in personal context even when firm membership exists", () => {
		expect(effectiveFirmIdForWorkspace(base)).toBeNull()
	})

	it("returns firm id only when active context is firm", () => {
		expect(
			effectiveFirmIdForWorkspace({
				...base,
				activeContext: "firm",
				activeSubOrgId: "firm-1",
			})
		).toBe("firm-1")
	})
})

describe("ensureClientPersonalSubOrgId profile bootstrap", () => {
	it("uses a conflict-safe insert when creating client profile rows", () => {
		const source = readFileSync(join(__dirname, "resolve-user-workspace.ts"), "utf8")
		const start = source.indexOf("export async function ensureClientPersonalSubOrgId(")
		const end = source.indexOf("/**\n * Resolve Personal vs Firm workspace", start)
		const method = source.slice(start, end)

		expect(method).toMatch(/insert\(clientProfiles\)[\s\S]*userId/)
		expect(method).toMatch(/insert\(clientProfiles\)[\s\S]*platformId: profilePlatformId/)
		expect(method).toContain("onConflictDoUpdate")
		expect(method).toContain("target: clientProfiles.userId")
	})

	it("uses the user's platform when selecting and creating workspace rows", () => {
		const source = readFileSync(join(__dirname, "resolve-user-workspace.ts"), "utf8")
		const start = source.indexOf("export async function ensureClientPersonalSubOrgId(")
		const end = source.indexOf("/**\n * Resolve Personal vs Firm workspace", start)
		const method = source.slice(start, end)

		expect(method).toContain("profilePlatformId")
		expect(method).toContain("eq(clientProfiles.platformId, profilePlatformId)")
		expect(method).toContain("eq(enpProfiles.platformId, profilePlatformId)")
		expect(method).toMatch(/insert\(subOrgs\)[\s\S]*platformId: profilePlatformId/)
		expect(method).toMatch(/insert\(clientProfiles\)[\s\S]*platformId: profilePlatformId/)
		expect(method).toContain("onConflictDoUpdate")
		expect(method).toContain("target: clientProfiles.userId")
	})

	it("checks stored personal and firm sub-orgs against the active platform", () => {
		const source = readFileSync(join(__dirname, "resolve-user-workspace.ts"), "utf8")
		const start = source.indexOf("export async function resolveUserWorkspace(")
		const end = source.indexOf("export async function switchUserWorkspace(", start)
		const method = source.slice(start, end)

		expect(method).toContain("eq(subOrgs.platformId, platformId)")
		expect(method).toContain("loadFirmName(firmCandidate, platformId)")
		expect(method).toContain("ensureClientPersonalSubOrgId(userId, platformId)")
	})
})
