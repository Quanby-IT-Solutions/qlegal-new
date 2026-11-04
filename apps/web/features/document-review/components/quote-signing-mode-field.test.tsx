import { render, screen } from "@testing-library/react"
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
			"I confirm this client signing status is correct."
		)
	})

	it("hides Signed and shows the unsigned reminder for a jurat", () => {
		const onChange = vi.fn()
		render(<QuoteSigningModeField value="pre_signed" onChange={onChange} unsignedOnly />)

		expect(screen.getByRole("alert")).toHaveTextContent(/This document must be unsigned/i)
		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.queryByText("Signed")).not.toBeInTheDocument()
		expect(onChange).toHaveBeenCalledWith("live")
	})
})
