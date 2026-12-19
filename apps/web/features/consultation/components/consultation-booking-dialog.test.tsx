import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { ConsultationBookingDialog } from "./consultation-booking-dialog"

const push = vi.fn()
const writeTarget = vi.hoisted(() => vi.fn())
const readAvailability = vi.hoisted(() => vi.fn())
const toastMessage = vi.hoisted(() => vi.fn())

vi.mock("sonner", () => ({ toast: { message: toastMessage, error: vi.fn() } }))
vi.mock("../lib/notarization-availability", async importOriginal => ({
	...(await importOriginal<typeof import("../lib/notarization-availability")>()),
	readNotarizationAvailability: readAvailability,
}))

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
		readAvailability.mockReset()
		readAvailability.mockResolvedValue("offered")
		toastMessage.mockReset()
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
		expect(redirect.pathname).toBe("/transactions/create")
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
		await user.click(screen.getByRole("button", { name: "Log in" }))
		const target = new URL(push.mock.calls[0]![0] as string, "https://x.test")
		expect(target.origin).toBe("https://x.test")
		const redirect = target.searchParams.get("redirect") ?? ""
		expect(redirect.startsWith("/transactions/create?")).toBe(true)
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
		expect(target.pathname).toBe("/transactions/create")
		expect(target.searchParams.get("scheduledAt")).toBe(selection.scheduledAtIso)
	})

	it("shows no disclaimer or checkbox when booking a consultation", () => {
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn
				returnHref="/u/enp_1?action=book"
				onOpenChange={vi.fn()}
			/>
		)
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
		expect(screen.queryByText(/Online Consultation Disclaimer/i)).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Continue booking" })).toBeEnabled()
	})

	it("still starts a notarization booking with the disclaimer unticked", () => {
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn
				purpose="notarization"
				onOpenChange={vi.fn()}
			/>
		)
		expect(screen.getByRole("button", { name: "Upload notarization documents" })).toBeDisabled()
	})
})

describe("ConsultationBookingDialog notarization re-check (T-007 §9)", () => {
	beforeEach(() => {
		push.mockReset()
		writeTarget.mockReset()
		readAvailability.mockReset()
		toastMessage.mockReset()
	})

	async function continueNotarization(props: {
		isLoggedIn?: boolean
		onNotarizationWithdrawn?: () => void
		onOpenChange?: (open: boolean) => void
	}) {
		const user = userEvent.setup()
		render(
			<ConsultationBookingDialog
				selection={selection}
				isLoggedIn={props.isLoggedIn ?? true}
				purpose="notarization"
				onOpenChange={props.onOpenChange ?? vi.fn()}
				onNotarizationWithdrawn={props.onNotarizationWithdrawn}
			/>
		)
		await tickDisclaimer(user)
		await user.click(
			screen.getByRole("button", {
				name: props.isLoggedIn === false ? "Sign up to book" : "Upload notarization documents",
			})
		)
	}

	it("re-reads the profile, then continues to /transactions while notarization is offered", async () => {
		readAvailability.mockResolvedValue("offered")
		await continueNotarization({})
		await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
		expect(readAvailability).toHaveBeenCalledWith("enp_1")
		expect(new URL(push.mock.calls[0]![0] as string, "https://x.test").pathname).toBe(
			"/transactions/create"
		)
		expect(toastMessage).not.toHaveBeenCalled()
	})

	it.each([[true], [false]])(
		"does not navigate when notarization was withdrawn (signed in: %s): §9 toast, consultation-only",
		async isLoggedIn => {
			readAvailability.mockResolvedValue("withdrawn")
			const onNotarizationWithdrawn = vi.fn()
			await continueNotarization({ isLoggedIn, onNotarizationWithdrawn })
			await waitFor(() => expect(onNotarizationWithdrawn).toHaveBeenCalledTimes(1))
			expect(toastMessage).toHaveBeenCalledWith(
				"Notarization isn't available with this professional right now. Showing consultation times."
			)
			expect(push).not.toHaveBeenCalled()
			expect(writeTarget).not.toHaveBeenCalled()
		}
	)

	it("closes the dialog when no page handles the withdrawal (e.g. /consultation)", async () => {
		readAvailability.mockResolvedValue("withdrawn")
		const onOpenChange = vi.fn()
		await continueNotarization({ onOpenChange })
		await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false))
		expect(push).not.toHaveBeenCalled()
	})

	it("continues when the check can't tell (no public page, network error): the server refuses", async () => {
		readAvailability.mockResolvedValue("unknown")
		await continueNotarization({})
		await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
		expect(toastMessage).not.toHaveBeenCalled()
	})

	it("never re-checks a consultation booking", async () => {
		const user = userEvent.setup()
		render(<ConsultationBookingDialog selection={selection} isLoggedIn onOpenChange={vi.fn()} />)
		await user.click(screen.getByRole("button", { name: "Continue booking" }))
		await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
		expect(readAvailability).not.toHaveBeenCalled()
	})

	it("blocks a second click while the check runs", async () => {
		let release: (v: string) => void = () => undefined
		readAvailability.mockReturnValue(new Promise(r => (release = r)))
		await continueNotarization({})
		expect(screen.getByRole("button", { name: "Upload notarization documents" })).toBeDisabled()
		release("offered")
		await waitFor(() => expect(push).toHaveBeenCalledTimes(1))
		expect(readAvailability).toHaveBeenCalledTimes(1)
	})
})
