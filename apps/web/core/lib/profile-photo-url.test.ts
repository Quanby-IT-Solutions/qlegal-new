import { afterEach, describe, expect, it, vi } from "vitest"

const ORIGINAL = {
	NEXT_PUBLIC_API_BASE_URL: process.env.NEXT_PUBLIC_API_BASE_URL,
	NEXT_PUBLIC_API_VERSION: process.env.NEXT_PUBLIC_API_VERSION,
}

afterEach(() => {
	process.env.NEXT_PUBLIC_API_BASE_URL = ORIGINAL.NEXT_PUBLIC_API_BASE_URL
	process.env.NEXT_PUBLIC_API_VERSION = ORIGINAL.NEXT_PUBLIC_API_VERSION
	vi.resetModules()
})

describe("resolveProfilePhotoSrc", () => {
	it("returns null for empty values", async () => {
		const { resolveProfilePhotoSrc } = await import("./profile-photo-url")
		expect(resolveProfilePhotoSrc(null)).toBeNull()
		expect(resolveProfilePhotoSrc("   ")).toBeNull()
	})

	it("keeps absolute https avatars", async () => {
		const { resolveProfilePhotoSrc } = await import("./profile-photo-url")
		const google =
			"https://lh3.googleusercontent.com/a/ACg8ocLTAfmiEr5f8qUzv2nPUk0U3jFt0FfmhusHtClU83_LbE04Hw=s96-c"
		expect(resolveProfilePhotoSrc(google)).toBe(google)
	})

	it("resolves uploaded profile photos against the public API base", async () => {
		process.env.NEXT_PUBLIC_API_BASE_URL = "https://notario.ph/api"
		process.env.NEXT_PUBLIC_API_VERSION = "v1"
		vi.resetModules()
		const { resolveProfilePhotoSrc } = await import("./profile-photo-url")
		expect(
			resolveProfilePhotoSrc("/api/v1/profile-photos/f8ea88fa-1f41-4014-9617-6e7ed67fc66e")
		).toBe("https://notario.ph/api/v1/profile-photos/f8ea88fa-1f41-4014-9617-6e7ed67fc66e")
	})
})
