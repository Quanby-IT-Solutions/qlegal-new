import { render, screen } from "@testing-library/react"
import { describe, expect, it, vi } from "vitest"

import type { SessionTokenChargePreview } from "@repo/contracts"

import { DocumentReviewQreditEstimate } from "./enp-session-qredit-estimate"

vi.mock("@/features/tokens/api/session-token-estimate.hooks", () => ({
	useDocumentReviewTokenEstimateQuery: () => ({
		data: {
			reviewRequestId: "rev_1",
			expectedSessionSignerCount: 2,
			participantCount: 2,
			documentCount: 1,
			livenessTokens: 3,
			documentTokens: 2,
			livekitTokens: 2,
			kycTokens: 0,
			totalTokens: 7,
			availableTokens: 20,
			tokenDebt: 0,
			isEstimate: true,
			alreadyCharged: false,
			breakdown: [
				{ label: "1 Principal Liveness + KYC & ID Verification", tokens: 1.5 },
				{ label: "ENP Liveness + KYC & ID Verification", tokens: 1.5 },
				{ label: "1 Principal Recorded Live Session", tokens: 1 },
				{ label: "ENP Recorded Live Session", tokens: 1 },
				{ label: "1 Principal Blockchain doc storage & security", tokens: 1 },
				{ label: "ENP Blockchain doc storage & security", tokens: 1 },
			],
		} satisfies SessionTokenChargePreview,
		isLoading: false,
		isError: false,
	}),
	useSessionTokenChargePreviewQuery: () => ({
		data: undefined,
		isLoading: false,
		isError: false,
	}),
}))

describe("DocumentReviewQreditEstimate live draft", () => {
	it("updates breakdown total from liveDraft signer count", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={3}
				liveDraft={{
					expectedSessionSignerCount: 3,
					sessionSignerRoles: ["enp", "principal", "witness"],
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					clientRecordingRequested: true,
					enpRecordingRequested: true,
				}}
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(screen.getByText("1 Principal Liveness + KYC & ID Verification")).toBeInTheDocument()
		expect(screen.getByText("1 Witness Liveness + KYC & ID Verification")).toBeInTheDocument()
		expect(screen.getByText("ENP Recorded Live Session")).toBeInTheDocument()
		expect(screen.getByText("1 Witness Blockchain doc storage & security")).toBeInTheDocument()
		expect(screen.getByText("10.5 Qredits")).toBeInTheDocument()
	})

	it("shows only ENP Recorded Live when only the ENP checkbox is ticked", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				liveDraft={{
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					clientRecordingRequested: false,
					enpRecordingRequested: true,
				}}
			/>
		)

		expect(screen.getByText("ENP Recorded Live Session")).toBeInTheDocument()
		expect(screen.queryByText("1 Principal Recorded Live Session")).not.toBeInTheDocument()
		expect(screen.getByText("6 Qredits")).toBeInTheDocument()
	})

	it("shows only Principal Recorded Live when only the client opted in at upload", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				liveDraft={{
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					clientRecordingRequested: true,
					enpRecordingRequested: false,
				}}
			/>
		)

		expect(screen.getByText("1 Principal Recorded Live Session")).toBeInTheDocument()
		expect(screen.queryByText("ENP Recorded Live Session")).not.toBeInTheDocument()
		expect(screen.getByText("6 Qredits")).toBeInTheDocument()
	})

	it("omits Recorded Live Session lines when neither party requests recording", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				liveDraft={{
					expectedSessionSignerCount: 2,
					sessionSignerRoles: ["enp", "principal"],
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "notarization",
					clientRecordingRequested: false,
					enpRecordingRequested: false,
				}}
			/>
		)

		expect(screen.getByText("Estimated session Qredits")).toBeInTheDocument()
		expect(screen.queryByText("ENP Recorded Live Session")).not.toBeInTheDocument()
		expect(screen.getByText("5 Qredits")).toBeInTheDocument()
	})

	it("shows consultation live-session breakdown only", () => {
		render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				appointmentPurpose="consultation"
				sessionMode="remote"
				liveDraft={{
					expectedSessionSignerCount: 2,
					documentCount: 1,
					sessionMode: "remote",
					appointmentPurpose: "consultation",
				}}
			/>
		)

		expect(screen.getByText("1 Client Live Session")).toBeInTheDocument()
		expect(screen.getByText("ENP Live Session")).toBeInTheDocument()
		expect(screen.getByText("2 Qredits")).toBeInTheDocument()
		expect(
			screen.getByText(/2 participants \(you and the client\) for this consultation\./)
		).toBeInTheDocument()
		expect(screen.queryByText(/Liveness \+ KYC/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/Blockchain doc storage/i)).not.toBeInTheDocument()
	})

	it("hides estimate for in-person consultation", () => {
		const { container } = render(
			<DocumentReviewQreditEstimate
				reviewRequestId="rev_1"
				expectedSessionSignerCount={2}
				appointmentPurpose="consultation"
				sessionMode="in_person"
			/>
		)

		expect(container).toBeEmptyDOMElement()
	})
})
