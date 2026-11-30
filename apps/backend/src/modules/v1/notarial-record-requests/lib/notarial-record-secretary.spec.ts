import {
	notarialActorAllowed,
	notarialReviewActor,
	notarialSecretaryMayAct,
	type NotarialReviewAction,
} from "./notarial-record-workflow"

/** RON-160: the ENP Secretary schedules and prepares fees; the ENP keeps every decision. */
describe("notarial record requests: secretary actions", () => {
	const secretaryActions: NotarialReviewAction[] = ["sendFeeQuote", "rescheduleInspection"]
	const enpOnly: NotarialReviewAction[] = [
		"approveInspection",
		"declineInspection",
		"acceptReproduction",
		"returnReproduction",
		"confirmPayment",
		"startVerification",
		"approveReproduction",
		"unableToVerify",
		"recordInspectionOutcome",
		"markNoShow",
		"releaseReproduction",
		"saveEnpUseOnly",
		"requestRequirements",
	]

	it("lets an ENP Secretary covering the ENP schedule and prepare the fee quote", () => {
		for (const action of secretaryActions) {
			expect(notarialReviewActor(action)).toBe("enp")
			expect(notarialSecretaryMayAct(action)).toBe(true)
			expect(notarialActorAllowed(action, "secretary", true)).toBe(true)
			expect(notarialActorAllowed(action, "enp", false)).toBe(true)
		}
	})

	it("keeps those actions away from secretaries who do not act for the ENP", () => {
		for (const action of secretaryActions) {
			expect(notarialActorAllowed(action, "secretary", false)).toBe(false)
			expect(notarialActorAllowed(action, "principal", false)).toBe(false)
		}
	})

	it("never lets a secretary approve, decline, accept, confirm, sign or release", () => {
		for (const action of enpOnly) {
			expect(notarialSecretaryMayAct(action)).toBe(false)
			expect(notarialActorAllowed(action, "secretary", true)).toBe(false)
			expect(notarialActorAllowed(action, "enp", false)).toBe(true)
		}
	})

	it("keeps principal actions with the principal", () => {
		expect(notarialActorAllowed("submitPayment", "principal", false)).toBe(true)
		expect(notarialActorAllowed("submitPayment", "secretary", true)).toBe(false)
		expect(notarialActorAllowed("submitPayment", "enp", false)).toBe(false)
	})
})