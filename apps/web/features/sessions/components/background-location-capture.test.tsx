import * as React from "react"
import { render } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { BackgroundLocationCapture } from "./background-location-capture"

const mocks = vi.hoisted(() => ({
	geo: {
		position: null as unknown,
		bestPosition: null as unknown,
		error: null as unknown,
		isLoading: true,
		isTimedOut: false,
		clearWatch: () => {},
	},
	geoEnabledArgs: [] as boolean[],
	mutate: vi.fn(),
}))

vi.mock("@/core/hooks/use-geolocation", () => ({
	useGeolocation: (_options: unknown, enabled: boolean) => {
		mocks.geoEnabledArgs.push(enabled)
		return mocks.geo
	},
}))

vi.mock("@/features/sessions/api/location-verification.hooks", () => ({
	useLocationVerification: () => ({ verifyLocation: { mutate: mocks.mutate } }),
}))

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_SESSION_GPS_MAX_ACCURACY_M: 200 } }))

function fix(accuracy: number) {
	return { coords: { latitude: 14.5, longitude: 121, accuracy } }
}

function resetGeo(patch: Partial<typeof mocks.geo> = {}) {
	Object.assign(
		mocks.geo,
		{ position: null, bestPosition: null, error: null, isLoading: true, isTimedOut: false },
		patch
	)
}

describe("BackgroundLocationCapture", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mocks.geoEnabledArgs.length = 0
		resetGeo()
	})

	it("renders nothing at all, in every state", () => {
		const { container, rerender } = render(
			<BackgroundLocationCapture appointmentId="apt-1" enabled={false} />
		)
		expect(container).toBeEmptyDOMElement()

		resetGeo({ error: { code: 1, message: "denied" } })
		rerender(<BackgroundLocationCapture appointmentId="apt-1" enabled />)
		expect(container).toBeEmptyDOMElement()
		expect(document.body.querySelector("[role=dialog], button")).toBeNull()
	})

	it("does not ask the browser for a location until enabled", () => {
		render(<BackgroundLocationCapture appointmentId="apt-1" enabled={false} />)
		expect(mocks.geoEnabledArgs.every(arg => arg === false)).toBe(true)
		expect(mocks.mutate).not.toHaveBeenCalled()
	})

	it("records the fix through verifyLocation and reports it once, even if the verdict is allowed", () => {
		resetGeo({ position: fix(20), bestPosition: fix(20), isLoading: false })
		mocks.mutate.mockImplementation((_input, options) =>
			options.onSuccess({ allowed: true, reason: "in_philippines" })
		)
		const onLocation = vi.fn()

		const { rerender } = render(
			<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={onLocation} />
		)
		rerender(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={onLocation} />)

		expect(mocks.mutate).toHaveBeenCalledTimes(1)
		expect(mocks.mutate.mock.calls[0]![0]).toEqual({
			latitude: 14.5,
			longitude: 121,
			accuracyMeters: 20,
			appointmentId: "apt-1",
		})
		expect(onLocation).toHaveBeenCalledTimes(1)
		expect(onLocation).toHaveBeenCalledWith({
			latitude: 14.5,
			longitude: 121,
			accuracyMeters: 20,
			verified: true,
		})
	})

	it("still reports a fix that is outside the Philippines, flagged unverified", () => {
		resetGeo({ position: fix(20), bestPosition: fix(20), isLoading: false })
		mocks.mutate.mockImplementation((_input, options) =>
			options.onSuccess({ allowed: false, reason: "outside_philippines" })
		)
		const onLocation = vi.fn()

		render(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={onLocation} />)

		expect(onLocation).toHaveBeenCalledWith(expect.objectContaining({ verified: false }))
	})

	it("still reports the fix when the server call fails", () => {
		resetGeo({ position: fix(20), bestPosition: fix(20), isLoading: false })
		mocks.mutate.mockImplementation((_input, options) => options.onError(new Error("down")))
		const onLocation = vi.fn()

		render(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={onLocation} />)

		expect(onLocation).toHaveBeenCalledWith(expect.objectContaining({ verified: false }))
	})

	it("ends quietly when permission is denied: no server call, no callback, no throw", () => {
		resetGeo({ error: { code: 1, message: "denied" }, isLoading: false })
		const onLocation = vi.fn()

		render(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={onLocation} />)

		expect(mocks.mutate).not.toHaveBeenCalled()
		expect(onLocation).not.toHaveBeenCalled()
	})

	it("ends quietly on a timeout with no fix", () => {
		resetGeo({ isTimedOut: true, isLoading: false })
		const onLocation = vi.fn()

		render(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={onLocation} />)

		expect(mocks.mutate).not.toHaveBeenCalled()
		expect(onLocation).not.toHaveBeenCalled()
	})

	it("uses the best fix so far when the wait runs out before the accuracy target", () => {
		resetGeo({ position: fix(900), bestPosition: fix(500), isTimedOut: true, isLoading: false })
		mocks.mutate.mockImplementation((_input, options) =>
			options.onSuccess({ allowed: true, reason: "in_philippines" })
		)

		render(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={vi.fn()} />)

		expect(mocks.mutate.mock.calls[0]![0]).toMatchObject({ accuracyMeters: 500 })
	})

	it("waits for a more accurate fix while time remains", () => {
		resetGeo({ position: fix(900), bestPosition: fix(900), isLoading: false })

		render(<BackgroundLocationCapture appointmentId="apt-1" enabled onLocation={vi.fn()} />)

		expect(mocks.mutate).not.toHaveBeenCalled()
	})
})
