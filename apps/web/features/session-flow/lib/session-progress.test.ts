import { describe, expect, it } from "vitest"

import type { NextStep } from "./next-step-guidance"
import {
	SESSION_PROGRESS_STEPS,
	sessionProgressIndex,
	sessionProgressStep,
	sessionProgressTone,
	shouldShowSessionProgress,
} from "./session-progress"

const base = {
	notarizationComplete: false,
	meetingStatus: "confirmed",
	sessionLive: false,
	startWindowOpen: false,
}

describe("sessionProgressIndex", () => {
	it("waits on the QChat session link while the meeting is scheduled", () => {
		expect(sessionProgressIndex(base)).toBe(1)
		expect(sessionProgressIndex({ ...base, meetingStatus: undefined })).toBe(1)
	})

	it("moves to Signing once the start window opens or the session is live", () => {
		expect(sessionProgressIndex({ ...base, startWindowOpen: true })).toBe(2)
		expect(sessionProgressIndex({ ...base, sessionLive: true })).toBe(2)
		expect(sessionProgressIndex({ ...base, meetingStatus: "in_session" })).toBe(2)
	})

	it("marks every step done when notarization is complete or the meeting ended", () => {
		expect(sessionProgressIndex({ ...base, notarizationComplete: true })).toBe(
			SESSION_PROGRESS_STEPS.length
		)
		expect(sessionProgressIndex({ ...base, meetingStatus: "ended" })).toBe(
			SESSION_PROGRESS_STEPS.length
		)
		// Completed wins over a still-open session signal.
		expect(sessionProgressIndex({ ...base, notarizationComplete: true, sessionLive: true })).toBe(
			SESSION_PROGRESS_STEPS.length
		)
	})
})

describe("sessionProgressTone", () => {
	it("only overrides the banner label for Signing and Completed", () => {
		expect(sessionProgressTone(1)).toBeUndefined()
		expect(sessionProgressTone(2)).toBe("signing")
		expect(sessionProgressTone(4)).toBe("completed")
	})
})

describe("sessionProgressStep", () => {
	const waiting: NextStep = {
		action: null,
		instruction: "Approved. Your session link will arrive in QChat before the scheduled time.",
		waitingOnOthers: true,
	}

	it("keeps the real guidance while the session link is pending", () => {
		expect(sessionProgressStep(waiting, 1, "client")).toBe(waiting)
		expect(sessionProgressStep(waiting, 1, "enp")).toBe(waiting)
	})

	it("uses the Signing copy for each role", () => {
		expect(sessionProgressStep(waiting, 2, "client").instruction).toBe(
			"The session is open. Join to sign the document."
		)
		expect(sessionProgressStep(waiting, 2, "enp").instruction).toBe(
			"The session is open. Start or join it to sign the document."
		)
		expect(sessionProgressStep(waiting, 2, "client").waitingOnOthers).toBe(false)
	})

	it("uses the Completed copy for both roles", () => {
		for (const viewer of ["client", "enp"] as const) {
			expect(sessionProgressStep(waiting, 4, viewer).instruction).toBe(
				"All parties have signed. This transaction is complete."
			)
		}
	})

	it("treats the ENP Start session label as status text once the session opens", () => {
		const enpStart: NextStep = {
			action: "Start session",
			instruction: "Available on this page once the scheduled window opens.",
			waitingOnOthers: false,
		}
		expect(sessionProgressStep(enpStart, 1, "enp")).toBe(enpStart)
		expect(sessionProgressStep(enpStart, 2, "enp")).toEqual({
			action: null,
			instruction: "The session is open. Start or join it to sign the document.",
			waitingOnOthers: false,
		})
	})

	it("never replaces guidance that carries an action", () => {
		const withAction: NextStep = {
			action: "Confirm notarial book",
			instruction: "Confirm the entry.",
			waitingOnOthers: false,
		}
		expect(sessionProgressStep(withAction, 2, "client")).toBe(withAction)
		expect(sessionProgressStep(withAction, 4, "enp")).toBe(withAction)
	})
})

describe("shouldShowSessionProgress", () => {
	const visible = {
		isApprovedMeeting: true,
		meetingStopped: false,
		isConsultation: false,
		hasSplitRenChildren: false,
		clientUsesIenSigning: false,
		isAssignedEnp: true,
	}

	it("shows for the client and the assigned ENP on an active approved meeting", () => {
		expect(shouldShowSessionProgress({ ...visible, viewer: "client" })).toBe(true)
		expect(shouldShowSessionProgress({ ...visible, viewer: "enp" })).toBe(true)
	})

	it("hides when the meeting is not an active approved REN meeting", () => {
		for (const viewer of ["client", "enp"] as const) {
			expect(shouldShowSessionProgress({ ...visible, viewer, isApprovedMeeting: false })).toBe(
				false
			)
			expect(shouldShowSessionProgress({ ...visible, viewer, meetingStopped: true })).toBe(false)
			expect(shouldShowSessionProgress({ ...visible, viewer, isConsultation: true })).toBe(false)
			expect(shouldShowSessionProgress({ ...visible, viewer, hasSplitRenChildren: true })).toBe(
				false
			)
		}
	})

	it("hides for a hybrid IEN client and for an ENP who is not assigned", () => {
		expect(
			shouldShowSessionProgress({ ...visible, viewer: "client", clientUsesIenSigning: true })
		).toBe(false)
		expect(shouldShowSessionProgress({ ...visible, viewer: "enp", isAssignedEnp: false })).toBe(
			false
		)
	})
})
