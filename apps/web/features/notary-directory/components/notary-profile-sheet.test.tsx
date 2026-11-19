import { render, screen } from "@testing-library/react"
import { describe, expect, it } from "vitest"

import { FIXTURE_NOTARIES } from "../lib/fixtures"

import { NotaryProfileSheet } from "./notary-profile-sheet"

describe("NotaryProfileSheet", () => {
	it("renders the public profile without an Email row or a mailto link", () => {
		const notary = FIXTURE_NOTARIES[0]!
		render(
			<NotaryProfileSheet
				notary={notary}
				open
				onOpenChange={() => undefined}
				onRequestAppointment={() => undefined}
			/>
		)

		expect(screen.getByText(`${notary.firstName} ${notary.lastName}`)).toBeInTheDocument()
		expect(screen.getByText("Phone")).toBeInTheDocument()
		expect(screen.getByText(notary.phone)).toBeInTheDocument()
		expect(screen.queryByText("Email")).not.toBeInTheDocument()
		expect(document.body.innerHTML).not.toContain("mailto:")
		expect(document.body.innerHTML.toLowerCase()).not.toContain("@enp.ph")
	})
})
