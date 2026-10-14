import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { consultationBrand } from "@/features/consultation/lib/consultation-brand"

import { ConsultationDisclaimer } from "./consultation-disclaimer"

describe("the online consultation disclaimer", () => {
	/**
	 * The whole point of the text: the advice belongs to the lawyer who gives it, not to the
	 * platform the client booked through. If the four acknowledgements ever drift, the one
	 * that matters is the first — a client must not leave this screen believing they have
	 * retained the company.
	 */
	it("says the platform is not the client's lawyer", () => {
		render(<ConsultationDisclaimer accepted={false} onAcceptedChange={vi.fn()} />)

		expect(screen.getByText(/No automatic attorney-client relationship/i)).toBeInTheDocument()
		expect(screen.getByText(/Independent legal professionals/i)).toBeInTheDocument()
		expect(screen.getByText(/No employment or agency relationship/i)).toBeInTheDocument()
		expect(screen.getByText(/Independent legal advice/i)).toBeInTheDocument()
		// The operating company is named in full, beside whichever brand the client sees.
		expect(screen.getAllByText(/Quanby Solutions, Inc\./).length).toBeGreaterThan(0)
		expect(screen.getAllByText(new RegExp(consultationBrand.shortName)).length).toBeGreaterThan(
			0
		)
	})

	it("reports the tick to its owner", async () => {
		const onAcceptedChange = vi.fn()
		const user = userEvent.setup()
		render(<ConsultationDisclaimer accepted={false} onAcceptedChange={onAcceptedChange} />)

		await user.click(
			screen.getByRole("checkbox", { name: /I have read and agree to the Online Consultation/i })
		)

		// The primitive passes its event details as a second argument; the tick is the first.
		expect(onAcceptedChange.mock.calls[0]?.[0]).toBe(true)
	})
})
