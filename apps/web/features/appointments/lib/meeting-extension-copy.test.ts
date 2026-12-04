import {
	clientPaysExtensionActionLabel,
	enpCoversExtensionActionLabel,
	formatExtensionBlockDurationPhrase,
	formatExtensionBlockShortLabel,
	renExtensionControls,
	resolveExtensionDisplayUnit,
	shouldHideUnfinishedTimerChoice,
	switchToEnpCoversExtensionActionLabel,
	unpaidClientPaysEnpCanCoverHint,
} from "./meeting-extension-copy"

describe("meeting-extension-copy", () => {
	it("formats short and long duration labels", () => {
		expect(formatExtensionBlockShortLabel(30)).toBe("30 min")
		expect(formatExtensionBlockShortLabel(60)).toBe("1 hour")
		expect(formatExtensionBlockDurationPhrase(60)).toBe("1 hour")
		expect(formatExtensionBlockDurationPhrase(90)).toBe("1 hour 30 minutes")
	})

	it("defaults REN to 30 min / ₱50", () => {
		expect(resolveExtensionDisplayUnit({})).toMatchObject({
			blockMinutes: 30,
			feePhp: 50,
			shortLabel: "30 min",
		})
	})

	it("uses consultation quote duration and fee from payment status", () => {
		expect(
			resolveExtensionDisplayUnit({
				extensionBlockMinutes: 60,
				extensionFeePerBlockPhp: 100,
				isConsultation: true,
			})
		).toMatchObject({
			blockMinutes: 60,
			feePhp: 100,
			shortLabel: "1 hour",
			feeLabel: "₱100",
		})
	})

	it("falls back to appointment duration for consultation when status omits block minutes", () => {
		expect(
			resolveExtensionDisplayUnit({
				durationMinutes: 90,
				isConsultation: true,
				extensionFeePerBlockPhp: 150,
			})
		).toMatchObject({
			blockMinutes: 90,
			feePhp: 150,
			shortLabel: "1 hour 30 min",
		})
	})

	it("shows request, approve, reject, and the timer choice without overlapping approve", () => {
		expect(
			renExtensionControls({
				isClient: true,
				isEnp: false,
				canRequest: true,
				canDecide: false,
				choiceRequired: false,
			}).showRequest
		).toBe(true)
		expect(
			renExtensionControls({
				isClient: false,
				isEnp: true,
				canRequest: false,
				canDecide: true,
				choiceRequired: false,
			})
		).toMatchObject({ showApprove: true, showReject: true, showTimerChoice: false })
		expect(
			renExtensionControls({
				isClient: false,
				isEnp: true,
				canRequest: false,
				canDecide: true,
				choiceRequired: true,
			})
		).toMatchObject({ showApprove: false, showReject: true, showTimerChoice: true })
		expect(
			renExtensionControls({
				isClient: false,
				isEnp: true,
				canRequest: false,
				canDecide: false,
				choiceRequired: false,
			}).showApprove
		).toBe(false)
	})

	it("hides Time is up after Extend or when the choice is no longer required", () => {
		expect(
			shouldHideUnfinishedTimerChoice({
				choiceRequired: true,
				requestStatus: "pending",
				forceHidden: false,
			})
		).toBe(false)
		expect(
			shouldHideUnfinishedTimerChoice({
				choiceRequired: true,
				requestStatus: "pending",
				forceHidden: true,
			})
		).toBe(true)
		expect(
			shouldHideUnfinishedTimerChoice({
				choiceRequired: false,
				requestStatus: "pending",
				forceHidden: false,
			})
		).toBe(true)
		expect(
			shouldHideUnfinishedTimerChoice({
				choiceRequired: true,
				requestStatus: "approved",
				forceHidden: false,
			})
		).toBe(true)
	})

	it("names the client-pays and ENP-covers actions separately", () => {
		expect(clientPaysExtensionActionLabel({ shortLabel: "30 min", clientFeePhp: 50 })).toBe(
			"Extend 30 min (client pays)"
		)
		expect(clientPaysExtensionActionLabel({ shortLabel: "30 min", clientFeePhp: 0 })).toBe(
			"Extend 30 min (no client fee)"
		)
		expect(enpCoversExtensionActionLabel("30 min")).toBe("Extend 30 min (ENP covers fee)")
		expect(switchToEnpCoversExtensionActionLabel()).toBe("Switch to ENP covers")
		expect(unpaidClientPaysEnpCanCoverHint("₱50")).toMatch(/switch to ENP covers/i)
	})
})
