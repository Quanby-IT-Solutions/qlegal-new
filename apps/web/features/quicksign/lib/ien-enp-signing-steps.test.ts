import { describe, expect, it } from "vitest"

import {
	CTC_STEP_NOT_NEEDED_HINT,
	enpCertificationRequired,
	enpPresenceSatisfied,
	ienStageAfterPartiesDone,
	resolveIenDocumentSteps,
} from "./ien-enp-signing-steps"

describe("enpCertificationRequired", () => {
	it("requires certification while the later document's attestation list is still loading", () => {
		expect(
			enpCertificationRequired({
				ienDocument: true,
				attestationRequired: undefined,
				sessionAttested: false,
			})
		).toBe(true)
	})

	it("accepts the server's session attestation for a later IEN document", () => {
		expect(
			enpCertificationRequired({
				ienDocument: true,
				attestationRequired: true,
				sessionAttested: false,
			})
		).toBe(true)

		// The later document gets this session-scoped result after the ENP certifies once.
		expect(
			enpCertificationRequired({
				ienDocument: true,
				attestationRequired: true,
				sessionAttested: true,
			})
		).toBe(false)
	})

	it("is never asked when attestations do not apply, or off an IEN document", () => {
		expect(
			enpCertificationRequired({
				ienDocument: true,
				attestationRequired: false,
				sessionAttested: false,
			})
		).toBe(false)
		expect(
			enpCertificationRequired({
				ienDocument: false,
				attestationRequired: true,
				sessionAttested: false,
			})
		).toBe(false)
	})
})

describe("enpPresenceSatisfied", () => {
	it("accepts an open gate or the ENP's own liveness + location", () => {
		expect(enpPresenceSatisfied(undefined)).toBe(false)
		expect(enpPresenceSatisfied({ gateOpen: true, self: {} })).toBe(true)
		expect(
			enpPresenceSatisfied({
				gateOpen: false,
				self: { livenessPassed: true, locationVerified: true },
			})
		).toBe(true)
		expect(
			enpPresenceSatisfied({
				gateOpen: false,
				self: { livenessPassed: true, locationVerified: false },
			})
		).toBe(false)
	})
})

describe("resolveIenDocumentSteps", () => {
	const base = {
		isPreSigned: false,
		signersReady: true,
		plotDone: true,
		linksSent: true,
		partiesDone: false,
		enpSigned: false,
	}
	const states = (r: ReturnType<typeof resolveIenDocumentSteps>) => r.steps.map(s => s.state)

	it("starts at witnesses with every later step locked and a reason", () => {
		const r = resolveIenDocumentSteps({
			...base,
			signersReady: false,
			plotDone: false,
			linksSent: false,
		})
		expect(r.steps.map(s => s.label)).toEqual([
			"Witnesses",
			"Plot fields",
			"Parties sign",
			"ENP seal",
		])
		expect(states(r)).toEqual(["current", "locked", "locked", "locked"])
		expect(r.steps.map(s => s.hint)).toEqual([
			"Add or confirm signers",
			"Save signers first",
			"Plot fields first",
			"After parties sign",
		])
		expect(r.currentIndex).toBe(0)
		expect(r.nextAction).toBeNull()
	})

	it("moves to plotting once signers are saved", () => {
		const r = resolveIenDocumentSteps({ ...base, plotDone: false, linksSent: false })
		expect(states(r)).toEqual(["done", "current", "locked", "locked"])
		expect(r.next).toMatch(/Plot the signature fields/)
	})

	it("asks for the location and links, then waits on parties (witness unlock)", () => {
		expect(resolveIenDocumentSteps({ ...base, linksSent: false }).next).toMatch(/signing location/)
		const r = resolveIenDocumentSteps(base)
		expect(r.currentIndex).toBe(2)
		expect(r.next).toMatch(/Witness links unlock after the principal/)
	})

	it("offers the one ENP action once parties are done", () => {
		const r = resolveIenDocumentSteps({ ...base, partiesDone: true })
		expect(states(r)).toEqual(["done", "done", "done", "current"])
		expect(r.steps[3]?.hint).toBe("Your turn")
		expect(r.nextAction).toBe("sign_enp")
	})

	it("is complete after the seal", () => {
		const r = resolveIenDocumentSteps({ ...base, partiesDone: true, enpSigned: true })
		expect(states(r)).toEqual(["done", "done", "done", "done"])
		expect(r.currentIndex).toBe(4)
		expect(r.nextAction).toBeNull()
	})

	it("keeps the Parties sign stage label for pre-signed documents", () => {
		const r = resolveIenDocumentSteps({ ...base, isPreSigned: true })
		expect(r.steps[2]?.label).toBe("Parties sign")
		expect(r.steps[2]?.hint).toBe("Waiting on attestations")
		expect(r.steps[3]?.hint).toBe("After attestation")
	})
})

describe("resolveIenDocumentSteps — Certified True Copy (RON-216)", () => {
	const ctc = {
		enpOnly: true,
		isPreSigned: true,
		signersReady: false,
		plotDone: false,
		linksSent: false,
		partiesDone: false,
		enpSigned: false,
	}

	it("skips witnesses, plot fields and parties sign and opens at ENP seal", () => {
		const r = resolveIenDocumentSteps(ctc)
		expect(r.steps.map(s => [s.key, s.state])).toEqual([
			["witnesses", "done"],
			["plot", "done"],
			["parties", "done"],
			["enp", "current"],
		])
		expect(r.steps.slice(0, 3).map(s => s.hint)).toEqual([
			CTC_STEP_NOT_NEEDED_HINT,
			CTC_STEP_NOT_NEEDED_HINT,
			CTC_STEP_NOT_NEEDED_HINT,
		])
		expect(r.currentIndex).toBe(3)
		expect(r.steps.some(s => s.hint === "Plot fields first")).toBe(false)
	})

	it("waits while the session is prepared, then offers the seal", () => {
		expect(resolveIenDocumentSteps(ctc).nextAction).toBeNull()
		expect(resolveIenDocumentSteps(ctc).steps[3]!.hint).toBe("Preparing the session")
		const ready = resolveIenDocumentSteps({ ...ctc, partiesDone: true })
		expect(ready.nextAction).toBe("sign_enp")
		expect(ready.steps[3]!.hint).toBe("Your turn")
		expect(ready.next).toMatch(/Certification of True Copy/)
	})

	it("is complete once sealed", () => {
		const r = resolveIenDocumentSteps({ ...ctc, partiesDone: true, enpSigned: true })
		expect(r.steps.every(s => s.state === "done")).toBe(true)
		expect(r.currentIndex).toBe(4)
		expect(r.nextAction).toBeNull()
	})

	it("leaves other documents on the four-step flow", () => {
		const r = resolveIenDocumentSteps({ ...ctc, enpOnly: false })
		expect(r.steps.map(s => s.state)).toEqual(["current", "locked", "locked", "locked"])
	})
})

describe("pre-signed: the ENP goes straight to the seal once the parties are done", () => {
	const preSigned = {
		isPreSigned: true,
		signersReady: true,
		plotDone: true,
		linksSent: true,
		enpSigned: false,
	}

	it("opens on ENP seal on (re)load when every presigned principal attested (all presigned)", () => {
		const r = resolveIenDocumentSteps({ ...preSigned, partiesDone: true })
		expect(r.steps[r.currentIndex]?.key).toBe("enp")
		expect(r.nextAction).toBe("sign_enp")
	})

	it("mixed: waits on Parties sign until the unsigned principal signed, then opens on ENP seal", () => {
		const waiting = resolveIenDocumentSteps({ ...preSigned, partiesDone: false })
		expect(waiting.steps[waiting.currentIndex]?.key).toBe("parties")
		expect(waiting.nextAction).toBeNull()
		const ready = resolveIenDocumentSteps({ ...preSigned, partiesDone: true })
		expect(ready.steps[ready.currentIndex]?.key).toBe("enp")
		expect(ready.nextAction).toBe("sign_enp")
	})

	it("drops a pinned Parties sign step the moment the last attestation lands (page already open)", () => {
		expect(
			ienStageAfterPartiesDone({ selectedStage: "parties", enpReadyToSign: true, enpSigned: false })
		).toBeNull()
		expect(
			ienStageAfterPartiesDone({ selectedStage: "plot", enpReadyToSign: true, enpSigned: false })
		).toBeNull()
	})

	it("keeps the ENP's pick while parties are still pending, after sealing, or on ENP seal", () => {
		expect(
			ienStageAfterPartiesDone({
				selectedStage: "parties",
				enpReadyToSign: false,
				enpSigned: false,
			})
		).toBe("parties")
		expect(
			ienStageAfterPartiesDone({ selectedStage: "parties", enpReadyToSign: true, enpSigned: true })
		).toBe("parties")
		expect(
			ienStageAfterPartiesDone({ selectedStage: "enp", enpReadyToSign: true, enpSigned: false })
		).toBe("enp")
		expect(
			ienStageAfterPartiesDone({ selectedStage: null, enpReadyToSign: true, enpSigned: false })
		).toBeNull()
	})
})
