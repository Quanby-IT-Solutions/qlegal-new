import { describe, expect, it } from "vitest"

import {
	findResolvedAttestationText,
	isAttestationActReady,
	resolveIenAttestationPromptText,
	type AttestationTemplateReadiness,
} from "./attestation-template-readiness"

const missingReadiness: AttestationTemplateReadiness = {
	ready: false,
	missing: [
		{
			notarizationType: "jurat",
			role: "enp",
			sessionMode: "remote",
			signingMode: "live",
			label: "Jurat (ENP)",
		},
	],
	resolvedTexts: [
		{
			notarizationType: "acknowledgment",
			role: "principal",
			sessionMode: "remote",
			signingMode: "live",
			content: "Resolved principal statement",
		},
	],
}

describe("attestation template readiness helpers", () => {
	it("treats an act as missing when it appears in the readiness payload", () => {
		expect(isAttestationActReady(missingReadiness, "jurat")).toBe(false)
		expect(isAttestationActReady(missingReadiness, "acknowledgment")).toBe(true)
		expect(isAttestationActReady({ ready: true, missing: [] }, "jurat")).toBe(true)
	})

	it("prefers recorded checkbox text over live template text", () => {
		expect(
			resolveIenAttestationPromptText({
				recordedAcknowledgmentText: "Historical snapshot",
				resolvedAttestationText: "New template",
				fallbackText: "Fallback",
			})
		).toBe("Historical snapshot")
	})

	it("uses backend resolved text when no historical snapshot exists", () => {
		expect(
			findResolvedAttestationText(missingReadiness, {
				notarizationType: "acknowledgment",
				role: "principal",
				sessionMode: "remote",
				signingMode: "live",
			})
		).toBe("Resolved principal statement")
	})
})
