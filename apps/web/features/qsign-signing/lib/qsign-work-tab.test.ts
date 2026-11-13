import { afterEach, describe, expect, it, vi } from "vitest"

import {
	notifyQsignWorkDone,
	qsignPlotHref,
	qsignSignHref,
	returnToMeetingSession,
	subscribeQsignWorkDone,
} from "./qsign-work-tab"

describe("qsign-work-tab", () => {
	afterEach(() => {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
	})

	it("builds plot and sign hrefs with the document id", () => {
		expect(
			qsignPlotHref({
				meetingId: "apt-1",
				documentId: "file-1",
				documentName: "Deed.pdf",
			})
		).toBe(
			"/appointments/apt-1/qsign-plot?documentFileId=file-1&documentName=Deed.pdf"
		)
		expect(
			qsignSignHref({
				meetingId: "apt-1",
				documentId: "file-1",
				role: "enp",
			})
		).toBe("/appointments/apt-1/qsign-sign?documentFileId=file-1&role=enp")
	})

	it("notifies the meeting tab and closes the work tab", () => {
		const focus = vi.fn()
		const close = vi.fn()
		const postMessage = vi.fn()
		const channelClose = vi.fn()
		vi.stubGlobal(
			"BroadcastChannel",
			class {
				postMessage = postMessage
				close = channelClose
				addEventListener = vi.fn()
				removeEventListener = vi.fn()
			}
		)
		const opener = { closed: false, focus }
		let closed = false
		Object.defineProperty(window, "opener", {
			configurable: true,
			value: opener,
		})
		Object.defineProperty(window, "closed", {
			configurable: true,
			get: () => closed,
		})
		vi.spyOn(window, "close").mockImplementation(() => {
			closed = true
			close()
		})
		vi.spyOn(window, "setTimeout").mockImplementation(((fn: TimerHandler) => {
			if (typeof fn === "function") fn()
			return 0
		}) as typeof setTimeout)

		returnToMeetingSession({
			meetingId: "apt-1",
			documentId: "file-1",
			kind: "plot",
		})

		expect(postMessage).toHaveBeenCalledWith(
			expect.objectContaining({
				meetingId: "apt-1",
				documentId: "file-1",
				kind: "plot",
			})
		)
		expect(focus).toHaveBeenCalled()
		expect(close).toHaveBeenCalled()
	})

	it("subscribes only to the matching meeting id", () => {
		const onMessage = vi.fn()
		let handler: ((event: MessageEvent) => void) | null = null
		vi.stubGlobal(
			"BroadcastChannel",
			class {
				postMessage = vi.fn()
				close = vi.fn()
				addEventListener = (_type: string, next: (event: MessageEvent) => void) => {
					handler = next
				}
				removeEventListener = vi.fn()
			}
		)

		const unsubscribe = subscribeQsignWorkDone("apt-1", onMessage)
		handler?.({
			data: {
				meetingId: "apt-2",
				documentId: "file-1",
				kind: "plot",
				at: "2026-11-11T12:00:00.000Z",
			},
		} as MessageEvent)
		handler?.({
			data: {
				meetingId: "apt-1",
				documentId: "file-1",
				kind: "sign",
				at: "2026-11-11T12:00:00.000Z",
			},
		} as MessageEvent)

		expect(onMessage).toHaveBeenCalledTimes(1)
		expect(onMessage).toHaveBeenCalledWith(
			expect.objectContaining({ meetingId: "apt-1", kind: "sign" })
		)
		unsubscribe()
		notifyQsignWorkDone({
			meetingId: "apt-1",
			documentId: "file-1",
			kind: "plot",
		})
	})
})
