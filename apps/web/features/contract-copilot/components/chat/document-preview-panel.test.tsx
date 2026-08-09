import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { DraftStreamState } from "@/features/contract-copilot/api/contract-copilot.hooks"

import { DocumentPreviewPanel } from "./document-preview-panel"

const doneState: DraftStreamState = {
	status: "done",
	draftText: "CONTRACT\n\nThis agreement is made between Party 1 and Party 2.",
	clauses: ["Parties", "Term"],
	missingInfo: [],
	disclaimer: "AI assist only, not legal advice.",
}

describe("DocumentPreviewPanel", () => {
	it(
		"opens and closes a fullscreen preview without clearing the sidebar preview",
		async () => {
			const user = userEvent.setup()

			render(
				<DocumentPreviewPanel
					state={doneState}
					isStreaming={false}
					canClose
					onClose={vi.fn()}
					onReviewDraft={vi.fn()}
				/>
			)

			expect(screen.queryByRole("dialog")).not.toBeInTheDocument()

			await user.click(screen.getByRole("button", { name: /full screen/i }))

			const dialog = await screen.findByRole("dialog")
			expect(within(dialog).getByRole("heading", { name: "Document Preview" })).toBeInTheDocument()
			expect(
				within(dialog).getByText("This agreement is made between Party 1 and Party 2.")
			).toBeInTheDocument()
			expect(document.getElementById("contract-copilot-fullscreen-print-area")).toBeInTheDocument()

			await user.click(within(dialog).getByRole("button", { name: "Close" }))

			expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
			expect(
				screen.getByText("This agreement is made between Party 1 and Party 2.")
			).toBeInTheDocument()
		},
		15_000
	)
})
