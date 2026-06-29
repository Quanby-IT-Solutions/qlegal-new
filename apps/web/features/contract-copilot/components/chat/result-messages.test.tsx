import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import type { SuggestContractCopilotResult } from "@repo/contracts"

import { SuggestResultMessage } from "./result-messages"

const suggestResult: SuggestContractCopilotResult = {
	disclaimer: "AI assist only, not legal advice.",
	alternatives: [
		{
			text: "Either party may terminate this agreement with 30 days written notice.",
			explanation: "Adds a clear notice period.",
			recommended: true,
		},
		{
			text: "Either party may terminate this agreement after giving reasonable written notice.",
			explanation: "Keeps the clause flexible.",
			recommended: false,
		},
		{
			text: "A party may terminate only after written notice and a reasonable cure period.",
			explanation: "Adds a cure period before termination.",
			recommended: false,
		},
	],
}

describe("SuggestResultMessage", () => {
	it("renders apply buttons when a current draft exists", () => {
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText="1. Term\nEither party may terminate with notice."
				onApplyAlternative={() => undefined}
			/>
		)

		expect(screen.getAllByRole("button", { name: "Apply" })).toHaveLength(3)
	})

	it("calls the apply handler with the selected alternative", async () => {
		const user = userEvent.setup()
		const onApplyAlternative = vi.fn()
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText="1. Term\nEither party may terminate with notice."
				onApplyAlternative={onApplyAlternative}
			/>
		)

		await user.click(screen.getAllByRole("button", { name: "Apply" })[0]!)

		expect(onApplyAlternative).toHaveBeenCalledWith(suggestResult.alternatives[0]?.text)
	})

	it("keeps apply enabled even when source matching must be handled by the parent", () => {
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText={"1. Term\nEither party may terminate this agreement\nwith notice."}
				onApplyAlternative={() => undefined}
			/>
		)

		expect(screen.getAllByRole("button", { name: "Apply" })[0]).toBeEnabled()
	})

	it("keeps apply clickable when the parent may report a match failure", async () => {
		const user = userEvent.setup()
		const onApplyAlternative = vi.fn()
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText="1. Term\nEither party may terminate with notice."
				onApplyAlternative={onApplyAlternative}
			/>
		)

		const button = screen.getAllByRole("button", { name: "Apply" })[0]!
		expect(button).toBeEnabled()
		await user.click(button)
		expect(onApplyAlternative).toHaveBeenCalledWith(suggestResult.alternatives[0]?.text)
	})

	it("does not render apply buttons without a current draft", () => {
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText={null}
				onApplyAlternative={() => undefined}
			/>
		)

		expect(screen.queryByRole("button", { name: "Apply" })).not.toBeInTheDocument()
	})

	it("renders apply feedback from the parent", () => {
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText="1. Term\nEither party may terminate with notice."
				applyNotice={{
					type: "error",
					text: "Could not regenerate the draft. Please try again.",
				}}
				onApplyAlternative={() => undefined}
			/>
		)

		expect(
			screen.getByText("Could not regenerate the draft. Please try again.")
		).toBeInTheDocument()
	})

	it("shows the clicked option as applying", () => {
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText="1. Term\nEither party may terminate with notice."
				applyingAlternativeText={suggestResult.alternatives[0]?.text}
				onApplyAlternative={() => undefined}
			/>
		)

		expect(screen.getByRole("button", { name: "Applying..." })).toBeDisabled()
		expect(screen.getAllByRole("button", { name: "Apply" })).toHaveLength(2)
	})

	it("renders successful regeneration feedback from the parent", () => {
		render(
			<SuggestResultMessage
				result={suggestResult}
				currentDraftText="1. Term\nEither party may terminate with notice."
				applyNotice={{
					type: "success",
					text: "Draft regenerated with the selected option.",
				}}
				onApplyAlternative={() => undefined}
			/>
		)

		expect(screen.getByText("Draft regenerated with the selected option.")).toBeInTheDocument()
	})
})
