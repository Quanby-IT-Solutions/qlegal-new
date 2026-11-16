import { beforeEach, describe, expect, it, vi } from "vitest"

import PublicProfileOpenGraphImage, { size } from "./opengraph-image"

const state = vi.hoisted(() => ({
	loaded: { status: "not-found" } as unknown,
	loadError: null as Error | null,
	imageCalls: [] as {
		tree: unknown
		init: { headers?: Record<string, string>; width: number; height: number }
	}[],
	socialCalls: [] as unknown[],
	photo: { status: "none" } as unknown,
	source: null as unknown,
}))

vi.mock("next/og", () => ({
	ImageResponse: class {
		constructor(
			tree: unknown,
			init: { headers?: Record<string, string>; width: number; height: number }
		) {
			state.imageCalls.push({ tree, init })
		}
	},
}))
vi.mock("@/core/brand/social-card-image", () => ({
	SocialCardImage: (options: unknown) => {
		state.socialCalls.push(options)
		return { shared: true }
	},
}))
vi.mock("@/features/public-profile/server/public-api-base", () => ({
	publicApiBase: () => "http://backend.test/api/v1",
}))
vi.mock("@/features/public-profile/server/load-public-profile", () => ({
	loadPublicProfile: async () => {
		if (state.loadError) throw state.loadError
		return state.loaded
	},
}))
vi.mock("@/features/public-profile/lib/og-photo", async importOriginal => {
	const actual = await importOriginal<typeof import("@/features/public-profile/lib/og-photo")>()
	return {
		...actual,
		resolveOgPhotoSource: (...args: Parameters<typeof actual.resolveOgPhotoSource>) => {
			state.source = args
			return actual.resolveOgPhotoSource(...args)
		},
		fetchOgPhoto: async () => state.photo,
	}
})

const profile = {
	id: "enp_1",
	displayName: "Atty. Ana Cruz",
	kind: "enp",
	photoUrl: "/api/v1/profile-photos/0b9c1c1e-6a3f-4d35-9c2f-0d3b3f6f1a11",
	city: "Makati",
	bionote: "SECRET BIO",
	offers: { notarization: true, consultation: true },
	commission: { validUntil: "2027-03-31T00:00:00.000Z" },
	isOnline: true,
}
const params = Promise.resolve({ userId: "enp_1" })

function treeText(node: unknown): string {
	return JSON.stringify(node, (_k, v) => (typeof v === "function" ? undefined : v))
}

describe("opengraph-image for /u/[userId]", () => {
	beforeEach(() => {
		state.loaded = { status: "ok", profile }
		state.loadError = null
		state.imageCalls = []
		state.socialCalls = []
		state.photo = { status: "none" }
	})

	it("is 1200 x 630", () => {
		expect(size).toEqual({ width: 1200, height: 630 })
	})

	it("returns the shared brand card for an ineligible profile, with no photo fetch", async () => {
		state.loaded = { status: "not-found" }
		await PublicProfileOpenGraphImage({ params })
		expect(state.socialCalls).toHaveLength(1)
		expect(state.imageCalls).toHaveLength(0)
		expect(state.source).toBeNull()
		expect(
			(state.socialCalls[0] as { headers: Record<string, string> }).headers["Cache-Control"]
		).toBe("public, max-age=60, s-maxage=60")
	})

	it("draws the card for a firm-member ENP exactly like any other profile (the endpoint decides)", async () => {
		state.loaded = {
			status: "ok",
			profile: { ...profile, id: "firm_member_enp", displayName: "Atty. Firm Member" },
		}
		await PublicProfileOpenGraphImage({ params: Promise.resolve({ userId: "firm_member_enp" }) })
		expect(state.socialCalls).toHaveLength(0)
		expect(treeText(state.imageCalls[0]!.tree)).toContain("Atty. Firm Member")
	})

	it("returns the shared card, never an error, when the backend fails", async () => {
		state.loadError = new Error("boom")
		await expect(PublicProfileOpenGraphImage({ params })).resolves.toEqual({ shared: true })
	})

	it("returns the shared card with a short cache when the visitor is rate limited", async () => {
		state.loaded = { status: "rate-limited" }
		await expect(PublicProfileOpenGraphImage({ params })).resolves.toEqual({ shared: true })
		expect(state.imageCalls).toHaveLength(0)
		expect(
			(state.socialCalls[0] as { headers: Record<string, string> }).headers["Cache-Control"]
		).toBe("public, max-age=60, s-maxage=60")
	})

	it("draws the photo when it loaded and caches the card for an hour", async () => {
		state.photo = { status: "ok", dataUrl: "data:image/png;base64,AAAA" }
		await PublicProfileOpenGraphImage({ params })
		const { tree, init } = state.imageCalls[0]!
		expect(treeText(tree)).toContain("data:image/png;base64,AAAA")
		expect(init.headers?.["Cache-Control"]).toContain("max-age=3600")
		expect(init).toMatchObject({ width: 1200, height: 630 })
	})

	it("falls back to initials and a 60 second cache when the photo fetch failed", async () => {
		state.photo = { status: "failed", reason: "timeout" }
		vi.spyOn(console, "warn").mockImplementation(() => undefined)
		await PublicProfileOpenGraphImage({ params })
		const { tree, init } = state.imageCalls[0]!
		expect(treeText(tree)).toContain('"AC"')
		expect(treeText(tree)).not.toContain("data:image")
		expect(init.headers?.["Cache-Control"]).toBe("public, max-age=60, s-maxage=60")
	})

	it("uses initials and the long cache when there is simply no photo", async () => {
		await PublicProfileOpenGraphImage({ params })
		const { tree, init } = state.imageCalls[0]!
		expect(treeText(tree)).toContain('"AC"')
		expect(init.headers?.["Cache-Control"]).toContain("max-age=3600")
	})

	it("draws only allow-listed fields: no bio, commission, fee, email or phone", async () => {
		await PublicProfileOpenGraphImage({ params })
		const text = treeText(state.imageCalls[0]!.tree)
		expect(text).toContain("Atty. Ana Cruz")
		expect(text).toContain("ENP · Makati")
		for (const forbidden of ["SECRET BIO", "2027", "Commission", "₱", "fee", "@"]) {
			expect(text).not.toContain(forbidden)
		}
	})
})
