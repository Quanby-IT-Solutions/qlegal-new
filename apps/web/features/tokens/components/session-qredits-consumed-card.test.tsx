import { render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { SessionQreditsConsumedCard } from "./session-qredits-consumed-card"

const basePreview: SessionTokenChargePreview = {
	appointmentId: "apt_1",
	expectedSessionSignerCount: 2,
	participantCount: 2,
	documentCount: 1,
	livenessTokens: 0,
	documentTokens: 0,
	livekitTokens: 0,
	kycTokens: 0,
	totalTokens: 2,
	availableTokens: 10,
	tokenDebt: 0,
	isEstimate: false,
	alreadyCharged: true,
	breakdown: [],
	meetingTimeNote: null,
}

let queryState: { data?: SessionTokenChargePreview; isLoading: boolean; isError: boolean }

vi.mock("@/features/tokens/api/session-token-estimate.hooks", () => ({
	useSessionTokenChargePreviewQuery: () => queryState,
}))

describe("SessionQreditsConsumedCard", () => {
	beforeEach(() => {
		queryState = { data: undefined, isLoading: false, isError: false }
	})

	it("lists the actual charges with total and postpaid split", () => {
		queryState.data = {
			...basePreview,
			charged: {
				totalTokens: 3,
				coveredByBalanceTokens: 1,
				postpaidTokens: 2,
				chargedAt: "2026-10-15T02:00:00.000Z",
				lines: [
					{ entryType: "session_fee", label: "Session fee", tokens: 2 },
					{ entryType: "session_liveness", label: "Liveness check", tokens: 1 },
				],
			},
		}

		render(<SessionQreditsConsumedCard appointmentId="apt_1" />)

		expect(screen.getByText("Qredits consumed")).toBeInTheDocument()
		expect(screen.getByText("Session fee")).toBeInTheDocument()
		expect(screen.getByText("Liveness check")).toBeInTheDocument()
		expect(screen.getByText("3 Qredits")).toBeInTheDocument()
		expect(screen.getByText(/billed on your postpaid statement/)).toBeInTheDocument()
	})

	it("shows per-signer lines like the send-quote breakdown", () => {
		queryState.data = {
			...basePreview,
			charged: {
				totalTokens: 2,
				coveredByBalanceTokens: 0,
				postpaidTokens: 2,
				chargedAt: "2026-10-15T03:43:00.000Z",
				lines: [
					{ entryType: "session_fee", label: "1 Principal × 1 Qredit", tokens: 1 },
					{ entryType: "session_fee", label: "ENP × 1 Qredit", tokens: 1 },
				],
			},
		}

		render(<SessionQreditsConsumedCard appointmentId="apt_1" />)

		expect(screen.getByText("1 Principal × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText("ENP × 1 Qredit")).toBeInTheDocument()
		expect(screen.getByText(/2 signers for this session \(including you\)/)).toBeInTheDocument()
	})

	it("says nothing was charged when the session has no charges", () => {
		queryState.data = { ...basePreview, charged: null }

		render(<SessionQreditsConsumedCard appointmentId="apt_1" />)

		expect(screen.getByText("No Qredits were charged for this session.")).toBeInTheDocument()
	})

	it("renders nothing on error", () => {
		queryState.isError = true

		const { container } = render(<SessionQreditsConsumedCard appointmentId="apt_1" />)

		expect(container).toBeEmptyDOMElement()
	})
})
