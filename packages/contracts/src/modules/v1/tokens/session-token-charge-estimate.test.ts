import { describe, expect, it } from "vitest"

import {
	estimateSessionTokenCharge,
	sessionParticipantRoles,
} from "./session-token-charge-estimate.js"

describe("estimateSessionTokenCharge", () => {
	it("matches REN table for Principal + Witness + ENP (10.5 Qredits)", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			documentCount: 1,
			sessionMode: "remote",
			enpUserId: "enp-1",
		})

		expect(estimate).toMatchObject({
			expectedSessionSignerCount: 3,
			participantCount: 3,
			livenessTokens: 4.5,
			livekitTokens: 3,
			documentTokens: 3,
			kycTokens: 0,
			totalTokens: 10.5,
		})
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Witness Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Principal Recorded Live Session", tokens: 1 },
			{ label: "1 Witness Recorded Live Session", tokens: 1 },
			{ label: "ENP Recorded Live Session", tokens: 1 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "1 Witness Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toContain("+1 Qredit per 30 minutes")
	})

	it("lists Principal and ENP individually for default two signers", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(7)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Principal Recorded Live Session", tokens: 1 },
			{ label: "ENP Recorded Live Session", tokens: 1 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("adds a separate Witness line for each additional signer", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 4,
			documentCount: 2,
			sessionMode: "remote",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(14)
		expect(estimate.participantCount).toBe(4)
		expect(estimate.livenessTokens).toBe(6)
		expect(
			estimate.breakdown.filter(line => line.label.startsWith("1 Witness Liveness")).length
		).toBe(2)
	})

	it("floors invalid signer counts to minimum of two", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 0,
			documentCount: 1,
			sessionMode: "hybrid",
			enpUserId: "enp-1",
		})

		expect(estimate.expectedSessionSignerCount).toBe(2)
		expect(estimate.totalTokens).toBe(7)
	})

	it("charges blockchain storage per participant, not per document", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			documentCount: 5,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.documentCount).toBe(5)
		expect(estimate.documentTokens).toBe(3)
		expect(estimate.totalTokens).toBe(10.5)
	})

	it("uses explicit signer roles in the breakdown", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "principal"],
			documentCount: 1,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(10.5)
		expect(estimate.breakdown.filter(line => line.label.includes("Principal"))).toHaveLength(6)
		expect(estimate.breakdown.filter(line => line.label.startsWith("ENP"))).toHaveLength(3)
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
		expect(sessionParticipantRoles(5)).toEqual({
			enpCount: 1,
			principalCount: 1,
			witnessCount: 3,
		})
	})
})
