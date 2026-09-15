import { describe, expect, it } from "vitest"

import {
	estimateSessionTokenCharge,
	renRecordedLiveInclusion,
	sessionParticipantRoles,
} from "./session-token-charge-estimate.js"

describe("estimateSessionTokenCharge", () => {
	it("matches REN table for Principal + Witness + ENP when both parties request recording", () => {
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

	it("includes only ENP Recorded Live when only the ENP checkbox is ticked", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.livekitTokens).toBe(1)
		expect(estimate.totalTokens).toBe(6)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Recorded Live Session", tokens: 1 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		])
	})

	it("includes only Principal Recorded Live when only the client opted in at upload", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(estimate.livekitTokens).toBe(1)
		expect(estimate.totalTokens).toBe(6)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Principal Recorded Live Session", tokens: 1 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		])
	})

	it("omits Recorded Live Session when neither party requests recording", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(5)
		expect(estimate.livekitTokens).toBe(0)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
			{ label: "ENP Blockchain doc storage & security", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toContain("+1 Qredit per 30 minutes")
	})

	it("omits Recorded Live Session for in-person (IEN) sessions", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(5)
		expect(estimate.livekitTokens).toBe(0)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
			{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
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
			clientRecordingRequested: true,
			enpRecordingRequested: true,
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
			clientRecordingRequested: true,
			enpRecordingRequested: true,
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
		expect(estimate.totalTokens).toBe(7.5)
	})

	it("uses explicit signer roles in the breakdown", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			sessionSignerRoles: ["enp", "principal", "principal"],
			documentCount: 1,
			sessionMode: "in_person",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(7.5)
		expect(estimate.breakdown.filter(line => line.label.includes("Principal"))).toHaveLength(4)
		expect(estimate.breakdown.filter(line => line.label.startsWith("ENP"))).toHaveLength(2)
		expect(estimate.breakdown.some(line => line.label.includes("Recorded Live"))).toBe(false)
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

	it("charges live session only for remote consultation (REN)", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(2)
		expect(estimate.livekitTokens).toBe(2)
		expect(estimate.livenessTokens).toBe(0)
		expect(estimate.documentTokens).toBe(0)
		expect(estimate.breakdown).toEqual([
			{ label: "1 Client Live Session", tokens: 1 },
			{ label: "ENP Live Session", tokens: 1 },
		])
		expect(estimate.meetingTimeNote).toBeNull()
	})
})

describe("renRecordedLiveInclusion", () => {
	it("tracks client and ENP opt-ins independently", () => {
		expect(
			renRecordedLiveInclusion({
				sessionMode: "remote",
				clientRecordingRequested: true,
				enpRecordingRequested: false,
			})
		).toEqual({ includePrincipal: true, includeWitness: true, includeEnp: false })
		expect(
			renRecordedLiveInclusion({
				sessionMode: "remote",
				clientRecordingRequested: false,
				enpRecordingRequested: true,
			})
		).toEqual({ includePrincipal: false, includeWitness: true, includeEnp: true })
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
