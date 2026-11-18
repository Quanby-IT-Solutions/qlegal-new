import { describe, expect, it } from "vitest"

import { enpCertificationRequired, resolveIenDocumentSteps } from "./ien-enp-signing-steps"

describe("enpCertificationRequired", () => {
	it("is owed on a meeting-scope document until confirmed in this opening", () => {
		expect(
			enpCertificationRequired({
				meetingScope: true,
				attestationRequired: true,
				confirmedThisOpen: false,
			})
		).toBe(true)
		expect(
			enpCertificationRequired({
				meetingScope: true,
				attestationRequired: undefined,
				confirmedThisOpen: false,
			})
		).toBe(true)
		expect(
			enpCertificationRequired({
				meetingScope: true,
				attestationRequired: true,
				confirmedThisOpen: true,
			})
		).toBe(false)
	})

	it("is never asked when the server says attestations do not apply, or off meeting scope", () => {
		expect(
			enpCertificationRequired({
				meetingScope: true,
				attestationRequired: false,
				confirmedThisOpen: false,
			})
		).toBe(false)
		expect(
			enpCertificationRequired({
				meetingScope: false,
				attestationRequired: true,
				confirmedThisOpen: false,
			})
		).toBe(false)
	})
})

describe("resolveIenDocumentSteps", () => {
	const base = {
		isPreSigned: false,
		plotDone: true,
		linksSent: true,
		partiesDone: false,
		enpSigned: false,
	}
	const states = (r: ReturnType<typeof resolveIenDocumentSteps>) => r.steps.map(s => s.state)

	it("starts at plotting", () => {
		const r = resolveIenDocumentSteps({ ...base, plotDone: false, linksSent: false })
		expect(states(r)).toEqual(["current", "upcoming", "upcoming", "upcoming"])
		expect(r.next).toMatch(/plot the signature fields/)
	})

	it("asks for the location and links before parties can sign", () => {
		const r = resolveIenDocumentSteps({ ...base, linksSent: false })
		expect(states(r)).toEqual(["done", "current", "upcoming", "upcoming"])
		expect(r.next).toMatch(/signing location/)
	})

	it("waits on parties, mentioning the witness unlock", () => {
		const r = resolveIenDocumentSteps(base)
		expect(r.next).toMatch(/Witness links unlock after the principal/)
	})

	it("points the ENP at Sign as notary once parties are done", () => {
		const r = resolveIenDocumentSteps({ ...base, partiesDone: true })
		expect(states(r)).toEqual(["done", "done", "current", "upcoming"])
		expect(r.next).toMatch(/Sign as notary \(ENP\)/)
	})

	it("is all done after the seal", () => {
		const r = resolveIenDocumentSteps({ ...base, partiesDone: true, enpSigned: true })
		expect(states(r)).toEqual(["done", "done", "done", "done"])
	})

	it("labels pre-signed parties as attesting", () => {
		const r = resolveIenDocumentSteps({ ...base, isPreSigned: true })
		expect(r.steps[1]?.label).toBe("Parties attest")
		expect(r.next).toMatch(/attest/)
	})
})
