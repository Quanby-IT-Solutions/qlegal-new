import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import { PUBLIC_PROFILE_BIONOTE_COLLAPSE_CHARS, PublicProfileAbout } from "./public-profile-about"

describe("PublicProfileAbout", () => {
	it("shows a short bionote in full as plain text", () => {
		render(<PublicProfileAbout bionote={"Admitted 2012. <b>Notary</b>"} />)
		expect(screen.getByText("Admitted 2012. <b>Notary</b>")).toBeInTheDocument()
		expect(screen.queryByRole("button")).not.toBeInTheDocument()
	})

	it("says so when there is no bionote", () => {
		render(<PublicProfileAbout bionote={null} />)
		expect(screen.getByText("This professional hasn't added a bionote yet.")).toBeInTheDocument()
	})

	it("collapses a long bionote and expands it with Read more", async () => {
		const long = "x".repeat(PUBLIC_PROFILE_BIONOTE_COLLAPSE_CHARS + 50)
		const user = userEvent.setup()
		render(<PublicProfileAbout bionote={long} />)
		expect(screen.queryByText(long)).not.toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Read more" }))
		expect(screen.getByText(long)).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Show less" }))
		expect(screen.queryByText(long)).not.toBeInTheDocument()
	})
})
