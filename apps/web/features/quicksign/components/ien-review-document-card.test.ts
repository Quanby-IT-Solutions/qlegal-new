import { describe, expect, it } from "vitest"

import {
	aggregateIenSessionHeadlinePhase,
	ienSessionHeadlineTitle,
	resolveEffectiveIenDocumentLinksSent,
	resolveIenDocumentEnpSigned,
	resolveIenDocumentHeadlinePhase,
	resolveIenDocumentPartySigningStatus,
	shouldShowIenLiveSigningPanel,
} from "../lib/ien-document-party-signing-status"

describe("resolveIenDocumentPartySigningStatus", () => {
	it("uses meeting principal status when project signatory sync is stale", () => {
		const status = resolveIenDocumentPartySigningStatus({
			projectSignatories: [{ role: "principal", signedAt: null }],
			meetingSigners: [{ role: "principal", status: "signed", signedAt: "2026-09-02T01:00:00Z" }],
			quoteWitnessCount: 0,
		})

		expect(status).toEqual({
			principalSigned: true,
			witnessesSigned: true,
			partiesDocumentComplete: true,
		})
	})

	it("keeps ENP signing blocked until all meeting witnesses sign", () => {
		const status = resolveIenDocumentPartySigningStatus({
			projectSignatories: [
				{ role: "principal", signedAt: "2026-09-02T01:00:00Z" },
				{ role: "witness", signedAt: null },
			],
			meetingSigners: [
				{ role: "principal", status: "signed", signedAt: "2026-09-02T01:00:00Z" },
				{ role: "witness", status: "waiting", signedAt: null },
			],
			quoteWitnessCount: 1,
		})

		expect(status).toEqual({
			principalSigned: true,
			witnessesSigned: false,
			partiesDocumentComplete: false,
		})
	})

	it("keeps Sign & seal blocked when selected to-sign principals are missing from meeting rows", () => {
		const status = resolveIenDocumentPartySigningStatus({
			projectSignatories: [
				{ role: "principal", signedAt: null },
				{ role: "principal", signedAt: null },
				{ role: "principal", signedAt: "2026-11-01T00:00:00Z" },
			],
			meetingSigners: [{ role: "principal", status: "signed", signedAt: "2026-11-01T00:00:00Z" }],
			quoteWitnessCount: 0,
		})

		expect(status).toEqual({
			principalSigned: false,
			witnessesSigned: true,
			partiesDocumentComplete: false,
		})
	})

	it("falls back to project signatories before meeting signer rows exist", () => {
		const status = resolveIenDocumentPartySigningStatus({
			projectSignatories: [
				{ role: "principal", signedAt: "2026-09-02T01:00:00Z" },
				{ role: "witness", signedAt: "2026-09-02T01:05:00Z" },
			],
			meetingSigners: [],
			quoteWitnessCount: 1,
		})

		expect(status).toEqual({
			principalSigned: true,
			witnessesSigned: true,
			partiesDocumentComplete: true,
		})
	})

	it("recovers live IEN links sent state from signed meeting rows after reload", () => {
		expect(
			resolveEffectiveIenDocumentLinksSent({
				isPreSigned: false,
				appointmentPrepared: true,
				inviteLinksSent: false,
				meetingSigners: [
					{ role: "principal", status: "signed", signedAt: "2026-09-02T01:00:00Z" },
					{ role: "notary", status: "current", signedAt: null },
				],
			})
		).toBe(true)
	})

	it("does not treat a prepared pre-signed IEN appointment as links sent until invites go out", () => {
		expect(
			resolveEffectiveIenDocumentLinksSent({
				isPreSigned: true,
				appointmentPrepared: true,
				inviteLinksSent: false,
				meetingSigners: [
					{ role: "principal", status: "signed", signedAt: "2026-11-04T01:00:00Z" },
				],
			})
		).toBe(false)
	})

	it("treats pre-signed IEN links as sent only after the invite flag is set", () => {
		expect(
			resolveEffectiveIenDocumentLinksSent({
				isPreSigned: true,
				appointmentPrepared: true,
				inviteLinksSent: true,
				meetingSigners: [],
			})
		).toBe(true)
	})

	it("does not treat a prepare-only live IEN appointment as links sent", () => {
		expect(
			resolveEffectiveIenDocumentLinksSent({
				isPreSigned: false,
				appointmentPrepared: true,
				inviteLinksSent: false,
				meetingSigners: [
					{ role: "principal", status: "current", signedAt: null },
					{ role: "notary", status: "waiting", signedAt: null },
				],
			})
		).toBe(false)
	})
})

describe("shouldShowIenLiveSigningPanel", () => {
	it("keeps the ENP sign action visible after parties complete even without handoff links", () => {
		expect(
			shouldShowIenLiveSigningPanel({
				isPreSigned: false,
				effectiveLinksSent: true,
				signerLinksCount: 0,
				enpReadyToSign: true,
				enpSigned: false,
			})
		).toBe(true)
	})

	it("keeps prepare-only live IEN hidden before links or signing activity exist", () => {
		expect(
			shouldShowIenLiveSigningPanel({
				isPreSigned: false,
				effectiveLinksSent: false,
				signerLinksCount: 1,
				enpReadyToSign: false,
				enpSigned: false,
			})
		).toBe(false)
	})
})

describe("ien session headline", () => {
	it("moves from plotting to client signing, then ENP, then congratulations", () => {
		expect(
			resolveIenDocumentHeadlinePhase({ plotDone: false, clientDone: false, enpSigned: false })
		).toBe("plotting")
		expect(
			resolveIenDocumentHeadlinePhase({ plotDone: true, clientDone: false, enpSigned: false })
		).toBe("client_signing")
		expect(
			resolveIenDocumentHeadlinePhase({ plotDone: true, clientDone: true, enpSigned: false })
		).toBe("enp_signing")
		expect(
			resolveIenDocumentHeadlinePhase({ plotDone: true, clientDone: true, enpSigned: true })
		).toBe("complete")
	})

	it("keeps the earliest document stage until notarization is complete", () => {
		expect(aggregateIenSessionHeadlinePhase(["client_signing", "plotting"], false)).toBe("plotting")
		expect(aggregateIenSessionHeadlinePhase(["complete", "enp_signing"], false)).toBe("enp_signing")
		expect(aggregateIenSessionHeadlinePhase(["complete"], false)).toBe("enp_signing")
		expect(aggregateIenSessionHeadlinePhase(["complete"], true)).toBe("complete")
	})

	it("labels each stage for the session card", () => {
		expect(ienSessionHeadlineTitle("plotting")).toBe("Plot signature")
		expect(ienSessionHeadlineTitle("client_signing")).toBe("Client Signing")
		expect(ienSessionHeadlineTitle("enp_signing")).toBe("Sign as ENP")
		expect(ienSessionHeadlineTitle("complete")).toBe("Congratulations!")
	})
})

describe("resolveIenDocumentEnpSigned", () => {
	it("uses the local ENP signed flag for live IEN immediately after returning from signing", () => {
		expect(
			resolveIenDocumentEnpSigned({
				isPreSigned: false,
				localEnpSigned: true,
				projectSigningComplete: false,
				meetingCompleted: false,
				presignedUsesDoconchainSeal: false,
				enpSignedValidForPresignedSeal: false,
				projectNotarySignedAt: null,
				meetingNotarySignedAt: null,
				meetingNotaryStatus: "waiting",
			})
		).toBe(true)
	})
})
