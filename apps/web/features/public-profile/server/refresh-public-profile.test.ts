import { beforeEach, describe, expect, it, vi } from "vitest"

import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

import { refreshPublicProfile } from "./refresh-public-profile"

const cache = vi.hoisted(() => ({ updateTag: vi.fn(), revalidatePath: vi.fn() }))

vi.mock("next/cache", () => cache)
vi.mock("@/features/dashboard/server/load-session-bootstrap", () => ({
	loadSessionBootstrap: vi.fn(),
}))

describe("refreshPublicProfile (revoke drops the /u cache)", () => {
	const bootstrap = vi.mocked(loadSessionBootstrap)

	beforeEach(() => {
		cache.updateTag.mockReset()
		cache.revalidatePath.mockReset()
		bootstrap.mockReset()
	})

	it.each(["admin", "super_admin"] as const)(
		"drops the tagged profile and path for a %s",
		async role => {
			bootstrap.mockResolvedValue({ role } as never)
			await expect(refreshPublicProfile("enp_1")).resolves.toEqual({ refreshed: true })
			expect(cache.updateTag).toHaveBeenCalledWith("public-profile:enp_1")
			expect(cache.revalidatePath).toHaveBeenCalledWith("/u/enp_1")
		}
	)

	it.each([["client"], ["enp"], ["sub_org_admin"]])("refuses a %s session", async role => {
		bootstrap.mockResolvedValue({ role } as never)
		await expect(refreshPublicProfile("enp_1")).resolves.toEqual({ refreshed: false })
		expect(cache.updateTag).not.toHaveBeenCalled()
	})

	it("refuses when there is no session", async () => {
		bootstrap.mockResolvedValue(null as never)
		await expect(refreshPublicProfile("enp_1")).resolves.toEqual({ refreshed: false })
		expect(cache.updateTag).not.toHaveBeenCalled()
	})

	it("ignores a malformed id without reading the session", async () => {
		await expect(refreshPublicProfile("a/b")).resolves.toEqual({ refreshed: false })
		expect(bootstrap).not.toHaveBeenCalled()
		expect(cache.updateTag).not.toHaveBeenCalled()
	})
})
