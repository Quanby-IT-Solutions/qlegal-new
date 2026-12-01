/// <reference types="@testing-library/jest-dom" />

import { useState } from "react"
import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { describe, expect, it, vi } from "vitest"

import { getEnpJumpSections, type EnpJumpHash } from "@/features/profile/lib/profile-tabs"

import { ProfileSectionTabs } from "./profile-section-tabs"

function JumpHarness({ includeSignature = true }: { includeSignature?: boolean }) {
	const sections = getEnpJumpSections({ includeSignature })
	const [activeHash, setActiveHash] = useState<EnpJumpHash | null>(null)
	const onJump = vi.fn((hash: EnpJumpHash) => setActiveHash(hash))
	return (
		<>
			<ProfileSectionTabs sections={sections} activeHash={activeHash} onJump={onJump} />
			<button type="button" onClick={() => onJump("signature")} hidden>
				probe
			</button>
		</>
	)
}

describe("ProfileSectionTabs jump buttons", () => {
	it("renders a jump button for each ENP section, including Signature when present", () => {
		render(<JumpHarness />)

		expect(screen.getByRole("navigation", { name: "Profile sections" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Practice Readiness" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Your Details" })).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: "Client Feedback" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Consultation Booking" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Notarial Act" })).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Signature" })).toBeInTheDocument()
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
	})

	it("omits the Signature button when that section is not rendered", () => {
		render(<JumpHarness includeSignature={false} />)
		expect(screen.queryByRole("button", { name: "Signature" })).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Notarial Act" })).toBeInTheDocument()
	})

	it("marks the clicked button as the current location", async () => {
		const user = userEvent.setup()
		render(<JumpHarness />)

		const signature = screen.getByRole("button", { name: "Signature" })
		await user.click(signature)
		expect(signature).toHaveAttribute("aria-current", "location")
		expect(screen.getByRole("button", { name: "Your Details" })).not.toHaveAttribute("aria-current")
	})
})
