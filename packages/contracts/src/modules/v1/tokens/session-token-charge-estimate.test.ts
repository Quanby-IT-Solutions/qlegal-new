import { describe, expect, it } from "vitest"

import {
	estimateSessionTokenCharge,
	sessionParticipantRoles,
} from "./session-token-charge-estimate.js"

describe("estimateSessionTokenCharge", () => {
	it("charges 1 Qredit per signer for REN notarization", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate).toMatchObject({
			expectedSessionSignerCount: 3,
			participantCount: 3,
			livenessTokens: 0,
			livekitTokens: 0,
			documentTokens: 0,
			kycTokens: 0,
			totalTokens: 3,
		})
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "1 Witness × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("ignores recording opt-ins for Qredit totals", () => {
		const both = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})
		const neither = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(both.totalTokens).toBe(2)
		expect(neither.totalTokens).toBe(2)
		expect(both.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
		expect(neither.meetingTimeNote).toBeNull()
	})

	it("charges the same flat rate for in-person (IEN) sessions", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(2)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("scales with declared signer count", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 4,
			documentCount: 2,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(4)
		expect(estimate.participantCount).toBe(4)
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("floors invalid signer counts to minimum of two", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 0,
			documentCount: 1,
			sessionMode: "hybrid",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.expectedSessionSignerCount).toBe(2)
		expect(estimate.totalTokens).toBe(2)
	})

	it("does not multiply by document count", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			documentCount: 5,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.documentCount).toBe(5)
		expect(estimate.totalTokens).toBe(3)
	})

	it("uses explicit signer roles for participant count", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "principal"],
			documentCount: 1,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(3)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
	})

	it("returns zero Qredits for in-person consultation (IEN)", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(0)
		expect(estimate.breakdown).toEqual([])
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("charges 2 Qredits for remote consultation (REN)", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(2)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Client × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toBeNull()
	})
})

describe("sessionParticipantRoles", () => {
	it("maps signer count to Principal, Witness, and ENP", () => {
		expect(sessionParticipantRoles(2)).toEqual({
			enpCount: 1,
			principalCount: 1,
			witnessCount: 0,
		})
		expect(sessionParticipantRoles(3)).toEqual({
			enpCount: 1,
			principalCount: 1,
			witnessCount: 1,
		})
	})
})
