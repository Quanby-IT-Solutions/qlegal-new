import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { EnpLegalSpecializationsCard } from "@/features/profile/components/enp-legal-specializations-card"

import { LegalExpertiseFieldsPicker } from "./legal-expertise-fields-picker"

const directory = vi.hoisted(() => ({ data: undefined as unknown }))

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useNotaryDirectoryQuery: () => directory,
}))

vi.mock("@/features/onboarding/api/profile-onboarding.hooks", () => ({
	useUpdateAuthProfileMutation: () => ({
		mutateAsync: vi.fn().mockResolvedValue({}),
		isPending: false,
	}),
}))

vi.mock("sonner", () => ({ toast: { success: vi.fn(), error: vi.fn() } }))

/** What a client is offered when they say what their concern is about. */
function clientOptions(): string[] {
	const { unmount } = render(<LegalExpertiseFieldsPicker value={[]} onChange={vi.fn()} />)
	const fields = screen
		.getAllByRole("checkbox")
		.map(box => box.getAttribute("aria-label") ?? "")
		.filter(Boolean)
	unmount()
	return fields
}

/** What one lawyer has on their profile. */
async function lawyerSelection(saved: string[]): Promise<string[]> {
	const user = userEvent.setup()
	const { unmount } = render(<EnpLegalSpecializationsCard saved={saved} />)
	await user.click(screen.getByRole("button", { name: "Edit" }))
	const chosen = screen
		.getAllByRole("button")
		.filter(button => button.getAttribute("aria-pressed") === "true")
		.map(button => within(button).getByText(/./).textContent ?? "")
		.filter(Boolean)
	unmount()
	return chosen
}

beforeEach(() => {
	directory.data = undefined
	vi.clearAllMocks()
})

/**
 * One direction: profiles fill the picker, never the reverse.
 *
 * The two lists used to be written separately — sixteen named practice areas on the
 * profile, ten grouped ones for the client — so "Civil & Family Law" matched nothing any
 * lawyer had ticked. Rather than keep two lists in step, the client's options are now read
 * from the lawyers' profiles, which makes drift impossible: there is one list, and the
 * people who practise the law own it.
 */
describe("the fields of law on both sides of a consultation", () => {
	it("offers a client exactly what the lawyers have on their profiles", async () => {
		const onProfile = await lawyerSelection(["Criminal Law", "Civil & Family Law"])
		directory.data = [{ id: "l1", legalSpecializations: onProfile }]

		expect(clientOptions()).toEqual([...onProfile].sort((a, b) => a.localeCompare(b)))
	})

	it("carries a lawyer's own addition through to the client", () => {
		// Typed into the profile's free-text row, in nobody's preset list.
		directory.data = [{ id: "l1", legalSpecializations: ["Maritime & Admiralty Law"] }]

		expect(clientOptions()).toEqual(["Maritime & Admiralty Law"])
	})

	it("no longer offers Area of education, even if a profile still lists it (QUA-308)", () => {
		directory.data = [{ id: "l1", legalSpecializations: ["Area of education", "Criminal Law"] }]

		expect(clientOptions()).toEqual(["Criminal Law"])
	})
})
