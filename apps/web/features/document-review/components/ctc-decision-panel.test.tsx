import { fireEvent, render, screen } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { CtcDecisionPanel } from "./ctc-decision-panel"

const approveMutateAsync = vi.fn()
const denyMutateAsync = vi.fn()

vi.mock("../api/document-review.hooks", () => ({
	useApproveCtcReviewMutation: () => ({ mutateAsync: approveMutateAsync, isPending: false }),
	useDenyCtcReviewMutation: () => ({ mutateAsync: denyMutateAsync, isPending: false }),
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

const base = {
	id: "review-1",
	enpId: "enp-1",
	status: "awaiting_enp_approval" as const,
	requiresCtcDecision: true,
	ctcDecision: null,
}

describe("CtcDecisionPanel (RON-125)", () => {
	beforeEach(() => {
		approveMutateAsync.mockReset().mockResolvedValue({})
		denyMutateAsync.mockReset().mockResolvedValue({})
	})

	it("renders nothing for requests that are not Certified True Copies", () => {
		const { container } = render(
			<CtcDecisionPanel request={{ ...base, requiresCtcDecision: false }} viewerIsAssignedEnp />
		)
		expect(container).toBeEmptyDOMElement()
	})

	it("lets the assigned ENP approve a paid request", () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp />)
		fireEvent.click(screen.getByRole("button", { name: "Approve" }))
		expect(approveMutateAsync).toHaveBeenCalledWith({ id: "review-1" })
	})

	it("shows the client a waiting message instead of actions", () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp={false} />)
		expect(screen.getByText(/Waiting for the ENP to approve/)).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Approve" })).not.toBeInTheDocument()
	})

	it("requires a reason and an explanation before denying", async () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp />)
		fireEvent.click(screen.getByRole("button", { name: "Deny" }))

		const submit = await screen.findByRole("button", { name: "Deny request" })
		expect(submit).toBeDisabled()

		fireEvent.click(
			screen.getByLabelText("Required supporting documents have not been submitted")
		)
		expect(submit).toBeDisabled()

		fireEvent.change(screen.getByLabelText("Explanation of decision"), {
			target: { value: "The copy is not legible." },
		})
		expect(submit).toBeEnabled()

		fireEvent.click(submit)
		expect(denyMutateAsync).toHaveBeenCalledWith({
			id: "review-1",
			reasons: ["missing_documents"],
			otherReason: undefined,
			explanation: "The copy is not legible.",
		})
	})

	it("requires the typed reason when Other is picked", async () => {
		render(<CtcDecisionPanel request={base} viewerIsAssignedEnp />)
		fireEvent.click(screen.getByRole("button", { name: "Deny" }))
		const submit = await screen.findByRole("button", { name: "Deny request" })

		fireEvent.click(screen.getByLabelText("Other"))
		fireEvent.change(screen.getByLabelText("Explanation of decision"), {
			target: { value: "See reason." },
		})
		expect(submit).toBeDisabled()
		fireEvent.change(screen.getByLabelText("Other reason"), { target: { value: "Wrong ENP" } })
		expect(submit).toBeEnabled()
	})

	it("shows the denial reasons and explanation once denied", () => {
		render(
			<CtcDecisionPanel
				request={{
					...base,
					status: "rejected",
					ctcDecision: {
						decision: "denied",
						decidedAt: "2026-11-22T05:00:00.000Z",
						reasons: ["overly_broad", "other"],
						otherReason: "Wrong ENP",
						explanation: "Ask the ENP who notarized it.",
					},
				}}
				viewerIsAssignedEnp={false}
			/>
		)
		expect(screen.getByText("Certified True Copy request declined")).toBeInTheDocument()
		expect(screen.getByText("Other: Wrong ENP")).toBeInTheDocument()
		expect(screen.getByText("Ask the ENP who notarized it.")).toBeInTheDocument()
	})
})
