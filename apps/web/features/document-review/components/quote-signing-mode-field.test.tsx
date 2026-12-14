import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import {
	CLIENT_SIGNING_STATUS_CONFIRM_LABEL,
	CLIENT_SIGNING_STATUS_HEADING,
	QuoteSigningModeField,
} from "./quote-signing-mode-field"

describe("QuoteSigningModeField", () => {
	it("labels the section Client signing status and keeps the option labels", () => {
		render(<QuoteSigningModeField value="live" onChange={() => {}} />)

		expect(screen.getByText(CLIENT_SIGNING_STATUS_HEADING)).toBeInTheDocument()
		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.getByText("Signed")).toBeInTheDocument()
		expect(CLIENT_SIGNING_STATUS_CONFIRM_LABEL).toBe(
			"I confirm that I have corrected and updated the Client Signing Status."
		)
		expect(screen.queryByText("Client Signing Status – Instructions")).not.toBeInTheDocument()
	})

	it("hides Signed when only Unsigned is allowed (Jurat)", () => {
		render(<QuoteSigningModeField value="live" onChange={() => {}} allowedModes={["live"]} />)

		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.queryByText("Signed")).not.toBeInTheDocument()
	})

	it("hides Signed and shows the unsigned reminder for a jurat", () => {
		const onChange = vi.fn()
		render(<QuoteSigningModeField value="pre_signed" onChange={onChange} unsignedOnly />)

		expect(screen.getByRole("alert")).toHaveTextContent("Jurat Documents Must Be Unsigned")
		expect(screen.getByRole("alert")).toHaveTextContent(
			"Previously signed documents apply to acknowledgement and affirmation or oath."
		)
		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.queryByText("Signed")).not.toBeInTheDocument()
		expect(onChange).toHaveBeenCalledWith("live")
	})

	it("shows date and place fields when Signed is selected with signedFacts", async () => {
		const user = userEvent.setup()
		const onSignedFactsChange = vi.fn()
		render(
			<QuoteSigningModeField
				value="pre_signed"
				onChange={() => {}}
				signedFacts={{ signedAt: "", signedLocation: "" }}
				onSignedFactsChange={onSignedFactsChange}
			/>
		)

		expect(screen.getByLabelText("Date signed")).toBeInTheDocument()
		expect(screen.getByLabelText("Place signed")).toBeInTheDocument()

		await user.type(screen.getByLabelText("Place signed"), "Quezon City")
		expect(onSignedFactsChange).toHaveBeenCalled()
		expect(onSignedFactsChange.mock.calls.at(-1)?.[0]).toEqual(
			expect.objectContaining({ signedLocation: expect.stringContaining("y") })
		)
	})

	it("hides date and place when Unsigned is selected", () => {
		render(
			<QuoteSigningModeField
				value="live"
				onChange={() => {}}
				signedFacts={{ signedAt: "2026-10-01", signedLocation: "Manila" }}
				onSignedFactsChange={() => {}}
			/>
		)

		expect(screen.queryByLabelText("Date signed")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Place signed")).not.toBeInTheDocument()
	})
})
