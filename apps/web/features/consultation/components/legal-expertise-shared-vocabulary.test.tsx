import { render, screen, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { LEGAL_EXPERTISE_FIELDS } from "@repo/contracts"

import { EnpLegalSpecializationsCard } from "@/features/profile/components/enp-legal-specializations-card"

import { LegalExpertiseFieldsPicker } from "./legal-expertise-fields-picker"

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

/** What a lawyer is offered when they say what they practise. */
async function lawyerOptions(): Promise<string[]> {
	const user = userEvent.setup()
	const { unmount } = render(<EnpLegalSpecializationsCard saved={[]} />)
	await user.click(screen.getByRole("button", { name: "Edit" }))
	const fields = screen
		.getAllByRole("button")
		.filter(button => button.hasAttribute("aria-pressed"))
		.map(button => within(button).getByText(/./).textContent ?? "")
		.filter(Boolean)
	unmount()
	return fields
}

beforeEach(() => {
	vi.clearAllMocks()
})

/**
 * One list, both sides.
 *
 * A client says which fields of law their concern falls under; a lawyer ticks which ones
 * they practise. Those answers are only comparable if they are drawn from the same list,
 * and they were not: the profile offered sixteen named practice areas — Civil Law, Family
 * Law, Property & Real Estate Law — while the client picked from ten grouped ones, so
 * "Civil & Family Law" matched nothing any lawyer had ever ticked.
 *
 * Rendered rather than read from source, because what matters is what each side is shown:
 * a filter applied in one picker and not the other would pass a source-level check and
 * still leave the two lists different on screen.
 */
describe("the fields of law on both sides of a consultation", () => {
	it("offers a client exactly what it offers a lawyer", async () => {
		const forClients = clientOptions()
		const forLawyers = await lawyerOptions()

		expect(forClients).toEqual([...LEGAL_EXPERTISE_FIELDS])
		expect(forLawyers).toEqual(forClients)
	})

	it("is the grouped list, not the lawyer's old one", async () => {
		const forLawyers = await lawyerOptions()

		expect(forLawyers).toContain("Civil & Family Law")
		// The superseded vocabulary split this into separate entries nobody could match.
		expect(forLawyers).not.toContain("Civil Law")
		expect(forLawyers).not.toContain("Family Law")
	})
})
