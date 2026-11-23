import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CtcDecisionPanel } from "./ctc-decision-panel"

const approveMutateAsync = vi.fn()
const denyMutateAsync = vi.fn()

vi.mock("../api/document-review.hooks", () => ({
	useApproveCtcReviewMutation: () => ({ mutateAsync: approveMutateAsync, isPending: false }),
	useDenyCtcReviewMutation: () => ({ mutateAsync: denyMutateAsync, isPending: false }),
	openCtcLetterPdf: vi.fn(),
	openCtcRequestLetterPdf: vi.fn(),
}))

vi.mock("@/env", () => ({ env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test" } }))
vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const base = {
	id: "review-1",
	enpId: "enp-1",
	status: "pending" as const,
	ctcDecision: null,
	ctc: {
		stage: "under_review" as const,
		referenceNo: "CTC-20261123-ABCDEF",
		registryActId: "act-1",
		supportingFiles: {
			validIdFileObjectId: "id-1",
			actingOnBehalf: false,
			authorityFileObjectId: null,
			principalCopyFileObjectId: null,
		},
	},
}

describe("CtcDecisionPanel (RON-125)", () => {
	beforeEach(() => {
		approveMutateAsync.mockReset().mockResolvedValue({})
		denyMutateAsync.mockReset().mockResolvedValue({})
	})

	it("renders nothing for requests that are not Certified True Copies", () => {
		const { container } = render(
			<CtcDecisionPanel request={{ ...base, ctc: null }} viewerIsAssignedEnp />
		)
		expect(container).toBeEmptyDOMElement()
	})

	it("shows the reference and status, and lets the originating ENP approve or deny", () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp />)
		expect(screen.getByText(/CTC-20261123-ABCDEF · Under Review/)).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Approve" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Deny" })).toBeInTheDocument()
		expect(screen.getByRole("link", { name: "Valid ID" })).toHaveAttribute(
			"href",
			"https://api.test/v1/files/id-1"
		)
	})

	it("never offers the decision to anyone else (principal, secretary)", () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp={false} />)
		expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
		expect(screen.getByText(/Waiting for the notary who notarized the record/)).toBeInTheDocument()
	})

	it("blocks a denial until a reason and an explanation are given", () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp />)
		fireEvent.click(screen.getByRole("button", { name: "Deny" }))
		const submit = screen.getByRole("button", { name: "Deny and send letter" })
		expect(submit).toBeDisabled()
		fireEvent.click(screen.getByLabelText(/Lack of Authorization/))
		expect(submit).toBeDisabled()
		fireEvent.change(screen.getByLabelText("III. Explanation"), {
			target: { value: "No authority shown." },
		})
		expect(submit).toBeEnabled()
		fireEvent.click(submit)
		expect(denyMutateAsync).toHaveBeenCalledWith({
			id: "review-1",
			reasons: ["lack_of_authorization"],
			otherReason: undefined,
			explanation: "No authority shown.",
			additionalRequirements: [],
		})
	})

	it("shows the denial and the letter once decided, with no payment due", () => {
		render(
			<CtcDecisionPanel
				request={{
					...base,
					status: "rejected",
					ctc: { ...base.ctc, stage: "denied" },
					ctcDecision: {
						decision: "denied",
						decidedAt: "2026-11-23T02:00:00.000Z",
						reasons: ["no_matching_records"],
						otherReason: null,
						explanation: "Not found.",
						additionalRequirements: ["The exact entry number"],
						approval: null,
						letterAvailable: true,
					},
				}}
				viewerIsAssignedEnp={false}
			/>
		)
		expect(screen.getByText(/No payment is due/)).toBeInTheDocument()
		expect(screen.getByText("No Matching Records Located")).toBeInTheDocument()
		expect(screen.getByText("The exact entry number")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Denial letter" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
	})
})
