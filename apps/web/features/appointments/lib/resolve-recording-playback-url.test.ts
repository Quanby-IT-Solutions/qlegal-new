import { afterEach, describe, expect, it, vi } from "vitest"

import { resolveRecordingPlaybackUrl } from "./resolve-recording-playback-url"

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test/" } }))

describe("resolveRecordingPlaybackUrl (T-009 L-c)", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
		vi.restoreAllMocks()
	})

	it("falls back to the streamed file when the API withholds the signed URL ({ url: null })", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(new Response(JSON.stringify({ url: null }), { status: 200 }))
			// A plain mocked response: jsdom's Blob can't back a real `Response` body.
			.mockResolvedValueOnce({
				ok: true,
				status: 200,
				blob: async () => new Blob(["video"], { type: "video/mp4" }),
			})
		vi.stubGlobal("fetch", fetchMock)
		const createObjectURL = vi.fn(() => "blob:recording")
		vi.stubGlobal("URL", Object.assign(URL, { createObjectURL }))

		await expect(resolveRecordingPlaybackUrl("file-1")).resolves.toBe("blob:recording")
		expect(fetchMock.mock.calls.map(c => c[0])).toEqual([
			"https://api.test/v1/files/file-1?variant=signed",
			"https://api.test/v1/files/file-1",
		])
	})

	it("uses a signed http(s) URL as is", async () => {
		const fetchMock = vi
			.fn()
			.mockResolvedValueOnce(
				new Response(JSON.stringify({ url: "https://cdn.test/f.mp4", expiresInSeconds: 3600 }))
			)
		vi.stubGlobal("fetch", fetchMock)
		await expect(resolveRecordingPlaybackUrl("file-1")).resolves.toBe("https://cdn.test/f.mp4")
		expect(fetchMock).toHaveBeenCalledTimes(1)
	})
})
