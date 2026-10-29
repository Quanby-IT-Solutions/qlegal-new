import { afterEach, describe, expect, it, vi } from "vitest"

import {
	lobbyMediaIssue,
	lobbyMediaIssueMessage,
	requestLobbyCameraAndMicrophone,
} from "./lobby-media-access"

function track(kind: "audio" | "video") {
	return { kind, readyState: "live" as const, stop: vi.fn() }
}

function stream(kinds: Array<"audio" | "video">) {
	const tracks = kinds.map(track)
	return {
		getTracks: () => tracks,
		getAudioTracks: () => tracks.filter(item => item.kind === "audio"),
		getVideoTracks: () => tracks.filter(item => item.kind === "video"),
	} as unknown as MediaStream
}

describe("lobby media access", () => {
	afterEach(() => {
		vi.unstubAllGlobals()
	})

	it("classifies permission, missing-device, and busy errors", () => {
		expect(lobbyMediaIssue(Object.assign(new Error("no"), { name: "NotAllowedError" }))).toBe(
			"denied"
		)
		expect(lobbyMediaIssue(Object.assign(new Error("no"), { name: "NotFoundError" }))).toBe(
			"missing"
		)
		expect(lobbyMediaIssue(Object.assign(new Error("no"), { name: "NotReadableError" }))).toBe(
			"busy"
		)
		expect(lobbyMediaIssueMessage("denied")).toMatch(/Allow/)
	})

	it("returns the combined camera and microphone stream when the browser allows both", async () => {
		const combined = stream(["audio", "video"])
		const getUserMedia = vi.fn(async () => combined)

		await expect(requestLobbyCameraAndMicrophone(getUserMedia)).resolves.toBe(combined)
		expect(getUserMedia).toHaveBeenCalledTimes(1)
		expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video: true })
	})

	it("asks for each device again after a combined permission denial", async () => {
		vi.stubGlobal(
			"MediaStream",
			class {
				constructor(public tracks: MediaStreamTrack[]) {}
				getTracks() {
					return this.tracks
				}
				getAudioTracks() {
					return this.tracks.filter(item => item.kind === "audio")
				}
				getVideoTracks() {
					return this.tracks.filter(item => item.kind === "video")
				}
			}
		)
		const video = stream(["video"])
		const audio = stream(["audio"])
		const getUserMedia = vi
			.fn()
			.mockRejectedValueOnce(Object.assign(new Error("denied"), { name: "NotAllowedError" }))
			.mockResolvedValueOnce(video)
			.mockResolvedValueOnce(audio)

		const result = await requestLobbyCameraAndMicrophone(getUserMedia)

		expect(getUserMedia).toHaveBeenNthCalledWith(2, { audio: false, video: true })
		expect(getUserMedia).toHaveBeenNthCalledWith(3, { audio: true, video: false })
		expect(result.getAudioTracks()).toHaveLength(1)
		expect(result.getVideoTracks()).toHaveLength(1)
	})

	it("stops a partial stream when only one device is allowed", async () => {
		const audio = stream(["audio"])
		const getUserMedia = vi
			.fn()
			.mockRejectedValueOnce(Object.assign(new Error("denied"), { name: "NotAllowedError" }))
			.mockRejectedValueOnce(Object.assign(new Error("denied"), { name: "NotAllowedError" }))
			.mockResolvedValueOnce(audio)

		await expect(requestLobbyCameraAndMicrophone(getUserMedia)).rejects.toMatchObject({
			name: "NotAllowedError",
		})
		expect(audio.getTracks()[0]?.stop).toHaveBeenCalled()
	})
})
