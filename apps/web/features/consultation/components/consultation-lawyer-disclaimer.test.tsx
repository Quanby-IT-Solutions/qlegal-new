import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { consultationBrand } from "@/features/consultation/lib/consultation-brand"

import { ConsultationLawyerDisclaimer } from "./consultation-lawyer-disclaimer"

describe("the lawyer's professional acknowledgment", () => {
	/**
	 * The client's disclaimer says the platform is not their lawyer. This is the other half
	 * of that sentence — the obligations only the lawyer carries — and the one a reviewer
	 * will look for is the undertaking not to record the session, since the platform opens a
	 * room that anyone in it could capture.
	 */
	it("states the eight undertakings", () => {
		render(<ConsultationLawyerDisclaimer accepted={false} onAcceptedChange={vi.fn()} />)

		for (const heading of [
			/Independent Professional Practice/i,
			/Attorney-Client Relationship/i,
			/Professional Responsibility/i,
			/Confidentiality and Data Privacy/i,
			/No Unauthorized Recording or Disclosure/i,
			/Recording and Platform Security/i,
			/Independent Relationship with the Platform/i,
			/Legal Consequences/i,
		]) {
			// `getAllBy`: "Attorney-Client Relationship" is a heading and a phrase in its body.
			expect(screen.getAllByText(heading).length).toBeGreaterThan(0)
		}

		expect(
			screen.getAllByText(/Code of Professional Responsibility and Accountability/).length
		).toBeGreaterThan(0)
		expect(screen.getAllByText(/Quanby Solutions, Inc\./).length).toBeGreaterThan(0)
		expect(screen.getAllByText(new RegExp(consultationBrand.shortName)).length).toBeGreaterThan(
			0
		)
	})

	it("reports the tick to its owner", async () => {
		const onAcceptedChange = vi.fn()
		const user = userEvent.setup()
		render(<ConsultationLawyerDisclaimer accepted={false} onAcceptedChange={onAcceptedChange} />)

		await user.click(screen.getByRole("checkbox", { name: /Professional Acknowledgment/i }))

		expect(onAcceptedChange.mock.calls[0]?.[0]).toBe(true)
	})
})
