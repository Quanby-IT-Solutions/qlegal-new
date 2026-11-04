import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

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
			"I Confirm that I have corrected the Client Signing Status"
		)
		expect(screen.getByText("Client Signing Status – Instructions")).toBeInTheDocument()
	})

	it("hides Signed when only Unsigned is allowed (Jurat)", () => {
		render(
			<QuoteSigningModeField value="live" onChange={() => {}} allowedModes={["live"]} />
		)

		expect(screen.getByText("Unsigned")).toBeInTheDocument()
		expect(screen.queryByText("Signed")).not.toBeInTheDocument()
	})
})
