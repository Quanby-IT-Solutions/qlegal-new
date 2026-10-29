import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LobbyMediaCheck } from "./lobby-media-check"

function track(kind: "audio" | "video") {
	return { kind, readyState: "live" as const, stop: vi.fn() }
}

function stream() {
	const tracks = [track("audio"), track("video")]
	return {
		getTracks: () => tracks,
		getAudioTracks: () => tracks.filter(item => item.kind === "audio"),
		getVideoTracks: () => tracks.filter(item => item.kind === "video"),
	} as unknown as MediaStream
}

describe("LobbyMediaCheck", () => {
	const getUserMedia = vi.fn()

	beforeEach(() => {
		getUserMedia.mockReset()
		getUserMedia.mockResolvedValue(stream())
		Object.defineProperty(window, "isSecureContext", { configurable: true, value: true })
		Object.defineProperty(navigator, "mediaDevices", {
			configurable: true,
			value: { getUserMedia },
		})
	})

	it("asks for the camera and microphone as soon as the lobby check mounts", async () => {
		const onReadyChange = vi.fn()
		render(<LobbyMediaCheck onReadyChange={onReadyChange} />)

		await waitFor(() => expect(onReadyChange).toHaveBeenCalledWith(true))
		expect(getUserMedia).toHaveBeenCalledWith({ audio: true, video: true })
		expect(screen.getByLabelText("Camera preview")).toBeInTheDocument()
	})

	it("shows how to allow access and asks again from the button", async () => {
		getUserMedia.mockRejectedValue(Object.assign(new Error("denied"), { name: "NotAllowedError" }))
		const onReadyChange = vi.fn()
		render(<LobbyMediaCheck onReadyChange={onReadyChange} />)

		expect(await screen.findByText(/blocked the camera or microphone/i)).toBeVisible()
		expect(onReadyChange).toHaveBeenCalledWith(false)

		getUserMedia.mockResolvedValue(stream())
		fireEvent.click(screen.getByRole("button", { name: "Allow camera and microphone" }))

		await waitFor(() => expect(onReadyChange).toHaveBeenCalledWith(true))
	})
})
