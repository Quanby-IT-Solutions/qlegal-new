import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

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

	it("does not crash the mic meter when the preview is released and re-enabled (QLEGAL-WEB-2)", async () => {
		// Browser-faithful AudioContext: throws the production TypeError on a non-stream,
		// which with the old `streamRef.current as MediaStream` cast crashed the page.
		class FakeAudioContext {
			createMediaStreamSource(input: unknown) {
				if (!input || typeof (input as MediaStream).getTracks !== "function") {
					throw new TypeError(
						"Failed to execute 'createMediaStreamSource' on 'AudioContext': parameter 1 is not of type 'MediaStream'."
					)
				}
				return { connect: vi.fn(), disconnect: vi.fn() }
			}
			createAnalyser() {
				return { fftSize: 256, getByteTimeDomainData: vi.fn() }
			}
			resume() {
				return Promise.resolve()
			}
			close() {
				return Promise.resolve()
			}
		}
		vi.stubGlobal("AudioContext", FakeAudioContext)

		const onReadyChange = vi.fn()
		const { rerender } = render(<LobbyMediaCheck onReadyChange={onReadyChange} />)
		await waitFor(() => expect(onReadyChange).toHaveBeenCalledWith(true))

		// Opening the meeting releases the preview (stream stopped, `ready` stays true)…
		rerender(<LobbyMediaCheck onReadyChange={onReadyChange} release />)
		// …then the meeting open is cancelled and the preview comes back.
		rerender(<LobbyMediaCheck onReadyChange={onReadyChange} />)

		// The meter must wait for the re-acquired stream instead of throwing on null.
		await waitFor(() => expect(getUserMedia).toHaveBeenCalledTimes(2))
		await waitFor(() => expect(onReadyChange).toHaveBeenLastCalledWith(true))
	})
})

afterEach(() => {
	vi.unstubAllGlobals()
})
