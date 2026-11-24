import { readFileSync } from "node:fs"
import { join } from "node:path"

import {
	buildSessionTokenDebitsFromParticipantCount,
	estimateSessionTokenCharge,
	summarizeSessionTokenDebits,
} from "./lib/token-purchase"

/**
 * Quote-paid Qredit charging: debit at payment using declared signers, keep session-end
 * idempotent via existing session_* ledger rows / alreadyCharged.
 */
describe("quote-paid session Qredit charge formula", () => {
	it("matches the quoted estimate for declared signers (pre-session)", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 4,
			sessionSignerRoles: ["enp", "principal", "witness", "witness"],
			documentCount: 2,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			uploadLimitMb: 25,
			enpUserId: "enp-1",
		})
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: estimate.participantCount,
			documentCount: 2,
			sessionMode: "remote",
			appointmentPurpose: "notarization",
			clientRecordingRequested: false,
			enpRecordingRequested: false,
			uploadLimitMb: 25,
		})

		expect(estimate.totalTokens).toBe(4)
		expect(summarizeSessionTokenDebits(debits).totalTokens).toBe(estimate.totalTokens)
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 4 }])
	})

	it("uses scheduled consultation duration for quote-paid time billing", () => {
		const estimate = estimateSessionTokenCharge({
			expectedSessionSignerCount: 2,
			documentCount: 0,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 60,
			enpUserId: "enp-1",
		})
		const debits = buildSessionTokenDebitsFromParticipantCount({
			enpUserId: "enp-1",
			participantCount: estimate.participantCount,
			documentCount: 0,
			sessionMode: "remote",
			appointmentPurpose: "consultation",
			durationMinutes: 60,
		})

		expect(estimate.totalTokens).toBe(2)
		expect(debits).toEqual([{ userId: "enp-1", entryType: "session_fee", amountTokens: 2 }])
	})
})

describe("quote-paid Qredit charge wiring", () => {
	const tokensSource = readFileSync(join(__dirname, "tokens.service.ts"), "utf8")
	const appointmentsSource = readFileSync(
		join(__dirname, "../appointments/appointments.service.ts"),
		"utf8"
	)
	const tlpeSource = readFileSync(
		join(__dirname, "../payments/payment-tlpe-webhook.service.ts"),
		"utf8"
	)
	const logsSource = readFileSync(
		join(__dirname, "../notarization-logs/notarization-logs.service.ts"),
		"utf8"
	)

	it("exposes chargeEnpQreditsForPaidQuote with quote-basis prepare and chargePhase metadata", () => {
		expect(tokensSource).toContain("async chargeEnpQreditsForPaidQuote(")
		expect(tokensSource).toContain("prepareQuotePaidSessionCharge")
		expect(tokensSource).toContain("computeQuotePaidSessionChargeInputs")
		expect(tokensSource).toContain('opts?.chargePhase?.trim() || "quote_paid"')
		expect(tokensSource).toContain("buildSessionTokenDebitsFromParticipantCount")
	})

	it("charges on heal, cash/billed/waived acceptance, and TLPE webhook without failing payment", () => {
		expect(appointmentsSource).toContain("enqueueQuotePaidQreditCharge")
		expect(appointmentsSource).toContain("chargeEnpQreditsForPaidQuote")

		const heal = appointmentsSource.slice(
			appointmentsSource.indexOf("private async healOnlineBookingPaymentSideEffects("),
			appointmentsSource.indexOf("private async markMeetingPaymentIntentSucceeded(")
		)
		expect(heal).toContain("this.enqueueQuotePaidQreditCharge(appointmentId)")

		const accept = appointmentsSource.slice(
			appointmentsSource.indexOf("private async finalizeBookingQuoteAcceptance("),
			appointmentsSource.indexOf("async declineBookingQuote(")
		)
		expect(accept).toContain("this.enqueueQuotePaidQreditCharge(row.id)")

		expect(tlpeSource).toContain("chargeEnpQreditsForPaidQuote(appointmentId)")
		expect(tlpeSource).toMatch(
			/finalizeInPersonQuoteAfterOnlinePayment\(appointmentId\)[\s\S]*chargeEnpQreditsForPaidQuote/
		)
	})

	it("keeps session-end charging idempotent when quote-paid ledger rows already exist", () => {
		expect(tokensSource).toContain("loadExistingSessionChargeFlags")
		expect(tokensSource).toMatch(
			/if \(computed\.alreadyCharged\) \{\s*const wallet = await this\.loadWalletState/
		)
		expect(tokensSource).toMatch(
			/No-ops when the quote-paid charge already[\s\S]*wrote core `session_\*` ledger rows/
		)
		// Notarization logs read the same session_* types — incomplete/void rows show
		// Qredits once the quote-paid debit exists, with no status filter.
		expect(logsSource).toContain("loadQreditsConsumedByAppointment")
		expect(logsSource).toContain("APPOINTMENT_QREDIT_CHARGE_TYPES")
		expect(logsSource).not.toMatch(
			/qreditsConsumed[\s\S]{0,200}completionStatus === ["']completed["']/
		)
	})
})
