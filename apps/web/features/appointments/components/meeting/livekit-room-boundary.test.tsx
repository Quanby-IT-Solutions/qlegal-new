import type { ReactNode } from "react"
import { act, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { LiveKitRoomBoundary } from "./livekit-room-boundary"

type RoomErrorHandlers = {
	onError?: (error: Error) => void
	onMediaDeviceFailure?: () => void
}

let roomHandlers: RoomErrorHandlers = {}

vi.mock("@livekit/components-react", () => ({
	LiveKitRoom: ({
		children,
		onError,
		onMediaDeviceFailure,
	}: RoomErrorHandlers & { children?: ReactNode }) => {
		roomHandlers = { onError, onMediaDeviceFailure }
		return <div data-testid="livekit-room">{children}</div>
	},
	ConnectionStateToast: () => null,
	RoomAudioRenderer: () => null,
}))

function namedError(name: string, message = name): Error {
	const error = new Error(message)
	error.name = name
	return error
}

function renderBoundary() {
	const clearJoinedRoom = vi.fn()
	render(
		<LiveKitRoomBoundary
			serverUrl="wss://livekit.example"
			token="join-token"
			onError={clearJoinedRoom}
		>
			<div>Meeting stage</div>
		</LiveKitRoomBoundary>
	)
	return clearJoinedRoom
}

describe("LiveKitRoomBoundary media capture errors", () => {
	afterEach(() => {
		roomHandlers = {}
		vi.useRealTimers()
	})

	it.each([
		"NotAllowedError",
		"PermissionDeniedError",
		"NotFoundError",
		"DevicesNotFoundError",
		"NotReadableError",
		"TrackStartError",
		"OverconstrainedError",
		"DeviceUnsupportedError",
		"TrackInvalidError",
	])("keeps the joined room for capture error %s", name => {
		const clearJoinedRoom = renderBoundary()

		act(() => {
			roomHandlers.onError?.(namedError(name))
		})

		expect(clearJoinedRoom).not.toHaveBeenCalled()
		expect(screen.getByTestId("livekit-room")).toBeInTheDocument()
		expect(screen.getByText("Meeting stage")).toBeInTheDocument()
	})

	it.each(["ConnectionError", "PublishTrackError", "SignalRequestError", "NegotiationError"])(
		"sends pre-signal, auth, and publish failure %s to the clear handler",
		name => {
			const clearJoinedRoom = renderBoundary()

			act(() => {
				roomHandlers.onError?.(namedError(name, "not allowed"))
			})

			expect(clearJoinedRoom).toHaveBeenCalledTimes(1)
			expect(clearJoinedRoom.mock.calls[0]?.[0]).toMatchObject({ name })
		}
	)

	it("sends an unknown error to the clear handler", () => {
		const clearJoinedRoom = renderBoundary()

		act(() => {
			roomHandlers.onError?.(namedError("BoomError"))
		})

		expect(clearJoinedRoom).toHaveBeenCalledTimes(1)
		expect(clearJoinedRoom.mock.calls[0]?.[0].name).toBe("BoomError")
	})

	it.each(["AbortError", "SecurityError"])(
		"clears the room for %s when no media-device callback fired",
		name => {
			const clearJoinedRoom = renderBoundary()

			act(() => {
				roomHandlers.onError?.(namedError(name))
			})

			expect(clearJoinedRoom).toHaveBeenCalledTimes(1)
		}
	)

	it.each(["AbortError", "SecurityError"])(
		"keeps the room for %s when the media-device callback just fired",
		name => {
			const clearJoinedRoom = renderBoundary()

			act(() => {
				roomHandlers.onMediaDeviceFailure?.()
				roomHandlers.onError?.(namedError(name))
			})

			expect(clearJoinedRoom).not.toHaveBeenCalled()
			expect(screen.getByText("Meeting stage")).toBeInTheDocument()
		}
	)

	it("does not let a media-device callback mask a fatal error", () => {
		const clearJoinedRoom = renderBoundary()

		act(() => {
			roomHandlers.onMediaDeviceFailure?.()
			roomHandlers.onError?.(namedError("ConnectionError", "unauthorized"))
		})

		expect(clearJoinedRoom).toHaveBeenCalledTimes(1)
		expect(clearJoinedRoom.mock.calls[0]?.[0].name).toBe("ConnectionError")
	})

	it("does not let a retained capture error mask a later fatal error", () => {
		const clearJoinedRoom = renderBoundary()

		act(() => {
			roomHandlers.onMediaDeviceFailure?.()
			roomHandlers.onError?.(namedError("NotAllowedError"))
		})
		expect(clearJoinedRoom).not.toHaveBeenCalled()

		act(() => {
			roomHandlers.onError?.(namedError("PublishTrackError"))
		})

		expect(clearJoinedRoom).toHaveBeenCalledTimes(1)
		expect(clearJoinedRoom.mock.calls[0]?.[0].name).toBe("PublishTrackError")
		expect(screen.getByTestId("livekit-room")).toBeInTheDocument()
	})

	it("does not let an expired media-device callback mask a later AbortError", () => {
		vi.useFakeTimers()
		const clearJoinedRoom = renderBoundary()

		act(() => {
			roomHandlers.onMediaDeviceFailure?.()
			vi.runAllTimers()
		})
		act(() => {
			roomHandlers.onError?.(namedError("AbortError"))
		})

		expect(clearJoinedRoom).toHaveBeenCalledTimes(1)
		expect(clearJoinedRoom.mock.calls[0]?.[0].name).toBe("AbortError")
	})
})
