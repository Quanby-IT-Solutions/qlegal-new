/// <reference types="@testing-library/jest-dom" />

import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it } from "vitest"

import type { ProfileTabId } from "@/features/profile/lib/profile-tabs"

import { ProfileSectionTabs } from "./profile-section-tabs"

function TabHarness({
	tabs,
	initial = "overview",
}: {
	tabs: readonly ProfileTabId[]
	initial?: ProfileTabId
}) {
	const [tab, setTab] = useState<ProfileTabId>(initial)
	return (
		<ProfileSectionTabs
			tabs={tabs}
			value={tab}
			onValueChange={setTab}
			panels={{
				"overview": <p>Overview panel</p>,
				"your-details": <p>Details panel</p>,
				"practice-readiness": <p>Readiness panel</p>,
			}}
		/>
	)
}

describe("ProfileSectionTabs", () => {
	const clientTabs = ["overview", "your-details"] as const
	const lawyerTabs = [
		"overview",
		"practice-readiness",
		"your-details",
		"client-feedback",
		"consultation-booking",
	] as const

	it("exposes tablist, tab, and tabpanel roles with the selected tab announced", () => {
		render(<TabHarness tabs={clientTabs} />)

		expect(screen.getByRole("tablist", { name: "Profile sections" })).toBeInTheDocument()
		const overview = screen.getByRole("tab", { name: "Overview" })
		const details = screen.getByRole("tab", { name: "Your Details" })
		expect(overview).toHaveAttribute("aria-selected", "true")
		expect(details).toHaveAttribute("aria-selected", "false")
		expect(screen.getByRole("tabpanel", { name: "Overview" })).toHaveTextContent("Overview panel")
		expect(screen.queryByText("Details panel")).not.toBeInTheDocument()
	})

	it("moves between tabs with arrow keys and Home", async () => {
		const user = userEvent.setup()
		render(<TabHarness tabs={lawyerTabs} />)

		const overview = screen.getByRole("tab", { name: "Overview" })
		overview.focus()
		expect(overview).toHaveFocus()

		await user.keyboard("{ArrowRight}")
		const readiness = screen.getByRole("tab", { name: "Practice Readiness" })
		expect(readiness).toHaveAttribute("aria-selected", "true")
		expect(screen.getByRole("tabpanel", { name: "Practice Readiness" })).toHaveTextContent(
			"Readiness panel"
		)

		await user.keyboard("{Home}")
		expect(screen.getByRole("tab", { name: "Overview" })).toHaveAttribute("aria-selected", "true")
	})

	it("does not render tabs that were not passed in", () => {
		render(<TabHarness tabs={clientTabs} />)
		expect(screen.queryByRole("tab", { name: "Practice Readiness" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Client Feedback" })).not.toBeInTheDocument()
		expect(screen.queryByRole("tab", { name: "Consultation Booking" })).not.toBeInTheDocument()
	})
})
