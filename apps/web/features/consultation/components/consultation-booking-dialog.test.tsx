import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ConsultationBookingDialog } from "./consultation-booking-dialog"

const push = vi.fn()
const writeTarget = vi.hoisted(() => vi.fn())

vi.mock("next/navigation", () => ({ useRouter: () => ({ push }) }))
vi.mock("@/features/enp-client-invite/lib/enp-client-invite-target", () => ({
	writeEnpClientInviteTarget: writeTarget,
}))

const selection = {
	enpId: "enp_1",
	enpDisplayName: "Atty. Ana Cruz",
	scheduledAtIso: "2026-11-17T02:00:00.000Z",
	dateLabel: "Tuesday, November 17",
	timeLabel: "10:00 AM",
	durationMinutes: 30,
	holdUntilLabel: "10:15 AM",
}

async function tickDisclaimer(user: ReturnType<typeof userEvent.setup>) {
	await user.click(
		screen.getByRole("checkbox", { name: /I have read and agree to the Online Consultation/i })
	)
}

describe("ConsultationBookingDialog returnHref", () => {
	beforeEach(() => {
		push.mockReset()
		writeTarget.mockReset()
	})

	it("without returnHref a guest goes on to /transactions after sign-in, exactly as on /consultation", async () => {
		const user = userEvent.setup()
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn={false}
				purpose="notarization"
				onOpenChange={vi.fn()}
			/>
		)
		await tickDisclaimer(user)
		await user.click(screen.getByRole("button", { name: "Sign up to book" }))

		const target = new URL(push.mock.calls[0]![0] as string, "https://x.test")
		expect(target.pathname).toBe("/register")
		const redirect = new URL(target.searchParams.get("redirect")!, "https://x.test")
		expect(redirect.pathname).toBe("/transactions")
		expect(redirect.searchParams.get("enpId")).toBe("enp_1")
		expect(redirect.searchParams.get("purpose")).toBe("notarization")
		expect(writeTarget).toHaveBeenCalledWith({ enpId: "enp_1", enpDisplayName: "Atty. Ana Cruz" })
		expect(
			screen.getByText(/directly to upload your notarization documents for this ENP/)
		).toBeInTheDocument()
	})

	it("without returnHref the consultation copy is unchanged", () => {
		render(
			<ConsultationBookingDialog selection={selection} isLoggedIn={false} onOpenChange={vi.fn()} />
		)
		expect(screen.getByText(/right back to finish booking with this lawyer/)).toBeInTheDocument()
	})

	it.each([
		["Sign up to book", "/register"],
		["Log in", "/login"],
	])("with returnHref %s sends the guest back to that page", async (label, path) => {
		const user = userEvent.setup()
		const returnHref = "/u/enp_1?action=book&purpose=notarization&slot=2026-11-17T02:00:00.000Z"
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn={false}
				purpose="notarization"
				returnHref={returnHref}
				onOpenChange={vi.fn()}
			/>
		)
		expect(screen.getByText(/right back to this page to finish booking/)).toBeInTheDocument()
		await tickDisclaimer(user)
		await user.click(screen.getByRole("button", { name: label }))

		const target = new URL(push.mock.calls[0]![0] as string, "https://x.test")
		expect(target.pathname).toBe(path)
		expect(target.searchParams.get("redirect")).toBe(returnHref)
		// The professional is still remembered for the client-invite flow.
		expect(writeTarget).toHaveBeenCalledWith({ enpId: "enp_1", enpDisplayName: "Atty. Ana Cruz" })
	})

	it.each([
		["an absolute URL", "https://evil.example/steal"],
		["a protocol-relative URL", "//evil.example/steal"],
		["a script URL", `java${"script"}:alert(1)`],
		["an encoded protocol-relative URL", "%2F%2Fevil.example%2Fsteal"],
		["a relative path with no leading slash", "u/enp_1"],
	])("ignores %s as returnHref and continues as it does without one", async (_label, bad) => {
		const user = userEvent.setup()
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn={false}
				returnHref={bad}
				onOpenChange={vi.fn()}
			/>
		)
		expect(screen.getByText(/right back to finish booking with this lawyer/)).toBeInTheDocument()
		await tickDisclaimer(user)
		await user.click(screen.getByRole("button", { name: "Log in" }))
		const target = new URL(push.mock.calls[0]![0] as string, "https://x.test")
		expect(target.origin).toBe("https://x.test")
		const redirect = target.searchParams.get("redirect") ?? ""
		expect(redirect.startsWith("/transactions?")).toBe(true)
		expect(redirect).not.toContain("evil.example")
	})

	it("the signed-in footer ignores returnHref and continues to /transactions as before", async () => {
		const user = userEvent.setup()
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn
				purpose="notarization"
				returnHref="/u/enp_1?action=book"
				onOpenChange={vi.fn()}
			/>
		)
		await tickDisclaimer(user)
		await user.click(screen.getByRole("button", { name: "Upload notarization documents" }))
		const target = new URL(push.mock.calls[0]![0] as string, "https://x.test")
		expect(target.pathname).toBe("/transactions")
		expect(target.searchParams.get("scheduledAt")).toBe(selection.scheduledAtIso)
	})

	it("starts with the disclaimer unticked, so consent is given again on return", () => {
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn
				returnHref="/u/enp_1?action=book"
				onOpenChange={vi.fn()}
			/>
		)
		expect(screen.getByRole("button", { name: "Continue booking" })).toBeDisabled()
	})
})
