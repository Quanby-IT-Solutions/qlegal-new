import { describe, expect, it } from "vitest"

import {
	STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
	consultationTimeBlockQredits,
	estimateSessionTokenCharge,
	normalizeQreditAmount,
	renMeetingExtraTimeQredits,
	sessionParticipantRoles,
} from "./session-token-charge-estimate.js"

describe("estimateSessionTokenCharge", () => {
	it("charges 1 Qredit per signer for REN notarization", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 3,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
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

	it("adds +1 Qredit when the client chose the 50 MB upload limit", () => {
		const base = {
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote" as const,
			enpUserId: "enp-1",
		}
		const upgraded = estimateSessionTokenCharge({ ...base, uploadLimitMb: 50 })
		expect(upgraded.totalTokens).toBe(3)
		expect(upgraded.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
			{ label: "Upload limit upgrade (50 MB) × 1 Qredit", tokens: 1 },
		])

		for (const uploadLimitMb of [25, 15, null, undefined]) {
			const estimate = estimateSessionTokenCharge({ ...base, uploadLimitMb })
			expect(estimate.totalTokens).toBe(2)
			expect(estimate.breakdown.some(row => row.label.startsWith("Upload limit"))).toBe(false)
		}

		const inPerson = estimateSessionTokenCharge({
			...base,
			sessionMode: "in_person",
			uploadLimitMb: 50,
		})
		expect(inPerson.totalTokens).toBe(3)

		const consultation = estimateSessionTokenCharge({
			...base,
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			uploadLimitMb: 50,
		})
		expect(consultation.totalTokens).toBe(2)
		expect(consultation.breakdown.at(-1)).toEqual({
			label: "Upload limit upgrade (50 MB) × 1 Qredit",
			tokens: 1,
		})
	})

	it("adds +1 Qredit for client recording and +1 for ENP recording", () => {
		const both = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})
		const clientOnly = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: true,
			enpRecordingRequested: false,
			enpUserId: "enp-1",
		})
		const enpOnly = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			clientRecordingRequested: false,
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

		expect(neither.totalTokens).toBe(2)
		expect(clientOnly.totalTokens).toBe(3)
		expect(enpOnly.totalTokens).toBe(3)
		expect(both.totalTokens).toBe(4)
		expect(both.breakdown).toEqual([
			{ label: "1 Principal × 1 Qredit", tokens: 1 },
			{ label: "ENP × 1 Qredit", tokens: 1 },
			{ label: "Client recording × 1 Qredit", tokens: 1 },
			{ label: "ENP recording × 1 Qredit", tokens: 1 },
		])
		expect(neither.meetingTimeNote).toBeNull()
	})

	it("does not charge recording opt-ins for in-person (IEN) sessions", () => {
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
			clientRecordingRequested: false,
			enpRecordingRequested: false,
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
			clientRecordingRequested: false,
			enpRecordingRequested: false,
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

	it("returns zero Qredits for defensive in_person consultation rows", () => {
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

	it("does not charge REN extra time Qredits for the default 30 minutes", () => {
		expect(renMeetingExtraTimeQredits(30)).toBe(0)
		expect(renMeetingExtraTimeQredits(null)).toBe(0)
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			durationMinutes: 30,
			enpUserId: "enp-1",
		})
		expect(estimate.totalTokens).toBe(2)
		expect(estimate.breakdown.some(row => row.label.startsWith("Extra meeting time"))).toBe(false)
	})

	it("charges 1 REN extra time Qredit per 30 minutes beyond the first", () => {
		expect(renMeetingExtraTimeQredits(60)).toBe(1)
		expect(renMeetingExtraTimeQredits(90)).toBe(2)
		const sixty = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			durationMinutes: 60,
			enpUserId: "enp-1",
		})
		const ninety = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			durationMinutes: 90,
			enpUserId: "enp-1",
		})
		expect(sixty.totalTokens).toBe(3)
		expect(sixty.breakdown).toContainEqual({
			label: "Extra meeting time (1 × 30 min) × 1 Qredit",
			tokens: 1,
		})
		expect(ninety.totalTokens).toBe(4)
		expect(ninety.breakdown).toContainEqual({
			label: "Extra meeting time (2 × 30 min) × 1 Qredit",
			tokens: 2,
		})
	})

	it("does not charge REN extra time Qredits for in-person notarization", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "in_person",
			appointmentPurpose: "notarization",
			durationMinutes: 90,
			enpUserId: "enp-1",
		})
		expect(estimate.totalTokens).toBe(2)
		expect(estimate.breakdown.some(row => row.label.startsWith("Extra meeting time"))).toBe(false)
	})

	it("charges 1 Qredit for default 30 min consultation (1 per 30 min in PH)", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(1)
		expect(estimate.breakdown).toEqual([{ label: "1 × 30 min × 1 Qredit", tokens: 1 }])
		expect(estimate.meetingTimeNote).toBeNull()
	})

	it("scales consultation Qredits by durationMinutes", () => {
		const sixty = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 60,
			enpUserId: "enp-1",
		})
		const ninety = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 90,
			enpUserId: "enp-1",
		})

		expect(sixty.totalTokens).toBe(2)
		expect(sixty.breakdown).toEqual([{ label: "2 × 30 min × 1 Qredit", tokens: 2 }])
		expect(ninety.totalTokens).toBe(3)
		expect(ninety.breakdown).toEqual([{ label: "3 × 30 min × 1 Qredit", tokens: 3 }])
	})

	it("charges 5 Qredits per 30 min when the client is outside the Philippines", () => {
		const thirty = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			isInPhilippines: false,
			enpUserId: "enp-1",
		})
		const ninety = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 90,
			isInPhilippines: false,
			enpUserId: "enp-1",
		})

		expect(thirty.totalTokens).toBe(5)
		expect(thirty.breakdown).toEqual([{ label: "1 × 30 min × 5 Qredits", tokens: 5 }])
		expect(ninety.totalTokens).toBe(15)
		expect(ninety.breakdown).toEqual([{ label: "3 × 30 min × 5 Qredits", tokens: 15 }])
	})

	it("applies staff OFW 50% time multiplier on overseas consultation (2.5 for 30 min)", () => {
		expect(
			consultationTimeBlockQredits(30, {
				isInPhilippines: false,
				timeMultiplier: STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
			})
		).toBe(2.5)
		expect(normalizeQreditAmount(2.5)).toBe(2.5)

		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 0,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 30,
			isInPhilippines: false,
			timeMultiplier: STAFF_OFW_CONSULTATION_QREDIT_TIME_MULTIPLIER,
			enpUserId: "enp-1",
		})
		expect(estimate.totalTokens).toBe(2.5)
		expect(estimate.breakdown[0]?.tokens).toBe(2.5)
		expect(estimate.breakdown[0]?.label).toBe("1 × 30 min × 5 Qredits × 50%")
	})

	it("coerces string time multipliers the same as numbers", () => {
		expect(
			consultationTimeBlockQredits(30, {
				isInPhilippines: false,
				timeMultiplier: "0.5" as unknown as number,
			})
		).toBe(2.5)
	})

	it("adds recording opt-ins to consultation totals", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 1,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			clientRecordingRequested: true,
			enpRecordingRequested: true,
			enpUserId: "enp-1",
		})

		expect(estimate.totalTokens).toBe(3)
		expect(estimate.breakdown).toEqual([
			{ label: "1 × 30 min × 1 Qredit", tokens: 1 },
			{ label: "Client recording × 1 Qredit", tokens: 1 },
			{ label: "ENP recording × 1 Qredit", tokens: 1 },
		])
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
