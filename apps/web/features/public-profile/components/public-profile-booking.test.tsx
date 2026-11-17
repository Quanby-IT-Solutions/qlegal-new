import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import {
	NOTARIZATION_WITHDRAWN_MESSAGE,
	PublicProfileBooking,
	SLOT_CHECK_FAILED_MESSAGE,
	SLOT_TAKEN_MESSAGE,
} from "./public-profile-booking"

const toastMessage = vi.hoisted(() => vi.fn())
const toastError = vi.hoisted(() => vi.fn())
const consumeIntent = vi.fn()
const state = vi.hoisted(() => ({
	intent: null as null | { action: "book"; purpose: string | null; slot: string | null },
	slots: {
		isPending: false,
		isFetching: false,
		isError: false,
		data: {
			timeZone: "Asia/Manila",
			slotDurationMinutes: 30,
			slots: ["2026-11-17T02:00:00.000Z", "2026-11-17T03:00:00.000Z"],
		},
	} as Record<string, unknown>,
	slotsCalls: [] as unknown[],
	dialogProps: null as null | Record<string, unknown>,
}))

vi.mock("sonner", () => ({ toast: { message: toastMessage, error: toastError } }))
vi.mock("./public-profile-intent-provider", () => ({
	usePublicProfileIntent: () => ({ intent: state.intent, consumeIntent }),
}))
vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useEnpOpenSlotsQuery: (...args: unknown[]) => {
		state.slotsCalls.push(args)
		return state.slots
	},
}))
vi.mock("@/features/consultation/components/consultation-schedule-grid", async importOriginal => {
	const actual =
		await importOriginal<
			typeof import("@/features/consultation/components/consultation-schedule-grid")
		>()
	return {
		...actual,
		ConsultationScheduleGrid: ({
			enpId,
			purpose,
			onSelectSlot,
		}: {
			enpId: string
			purpose: string
			onSelectSlot: (slot: unknown) => void
		}) => (
			<div data-testid="grid" data-enp={enpId} data-purpose={purpose}>
				<button
					onClick={() =>
						onSelectSlot(
							actual.buildConsultationSlotSelection({
								iso: "2026-11-17T02:00:00.000Z",
								timeZone: "Asia/Manila",
								durationMinutes: 30,
							})
						)
					}
				>
					pick 10am
				</button>
			</div>
		),
	}
})
vi.mock("@/features/consultation/components/consultation-booking-dialog", () => ({
	ConsultationBookingDialog: (props: Record<string, unknown>) => {
		state.dialogProps = props
		const selection = props.selection as { scheduledAtIso: string; timeLabel: string } | null
		return selection ? (
			<div role="dialog" aria-label="booking">
				{selection.scheduledAtIso}|{selection.timeLabel}|{String(props.isLoggedIn)}|
				{String(props.purpose)}
			</div>
		) : null
	},
}))

const enp = {
	id: "enp_1",
	displayName: "Atty. Ana Cruz",
	offers: { notarization: true, consultation: true },
}
const lawyer = { ...enp, id: "law_1", offers: { notarization: false, consultation: true } }

function renderBooking(
	profile = enp,
	props: {
		initialPurpose?: "notarization" | "consultation"
		isLoggedIn?: boolean
		isOwner?: boolean
	} = {}
) {
	return render(
		<PublicProfileBooking
			profile={profile}
			initialPurpose={props.initialPurpose ?? "notarization"}
			isLoggedIn={props.isLoggedIn ?? true}
			isOwner={props.isOwner ?? false}
		/>
	)
}

describe("PublicProfileBooking tabs", () => {
	beforeEach(() => {
		toastMessage.mockReset()
		toastError.mockReset()
		consumeIntent.mockReset()
		state.intent = null
		state.slotsCalls = []
		state.dialogProps = null
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: false,
			data: {
				timeZone: "Asia/Manila",
				slotDurationMinutes: 30,
				slots: ["2026-11-17T02:00:00.000Z", "2026-11-17T03:00:00.000Z"],
			},
		}
	})

	it("gives an ENP both tabs with Notarization first and selected by default", () => {
		renderBooking()
		const tabs = screen.getAllByRole("tab")
		expect(tabs.map(tab => tab.textContent)).toEqual(["Notarization", "Consultation"])
		expect(tabs[0]).toHaveAttribute("aria-selected", "true")
		expect(screen.getByRole("heading", { name: "Book Atty. Ana Cruz" })).toBeInTheDocument()
		expect(screen.getByTestId("grid")).toHaveAttribute("data-purpose", "notarization")
	})

	it("opens Consultation when asked to, and switching resets the grid and any picked slot", async () => {
		const user = userEvent.setup()
		renderBooking(enp, { initialPurpose: "consultation" })
		expect(screen.getByTestId("grid")).toHaveAttribute("data-purpose", "consultation")
		await user.click(screen.getByRole("button", { name: "pick 10am" }))
		expect(screen.getByRole("dialog", { name: "booking" })).toBeInTheDocument()
		await user.click(screen.getByRole("tab", { name: "Notarization" }))
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(screen.getByTestId("grid")).toHaveAttribute("data-purpose", "notarization")
	})

	it("gives a lawyer Consultation only: no tabs, no Notarization anywhere", () => {
		renderBooking(lawyer, { initialPurpose: "consultation" })
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Book a consultation" })).toBeInTheDocument()
		expect(screen.queryByText(/Notarization/)).not.toBeInTheDocument()
		expect(screen.getByTestId("grid")).toHaveAttribute("data-purpose", "consultation")
	})

	it("shows a notarization-only ENP without a switch", () => {
		renderBooking({ ...enp, offers: { notarization: true, consultation: false } })
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
		expect(screen.getByRole("heading", { name: "Book a notarization" })).toBeInTheDocument()
	})

	it("renders nothing for a profile that offers nothing", () => {
		const { container } = renderBooking({
			...enp,
			offers: { notarization: false, consultation: false },
		})
		expect(container).toBeEmptyDOMElement()
	})

	it("hands the dialog a return link to this page with the purpose and the chosen slot", async () => {
		const user = userEvent.setup()
		renderBooking(enp, { isLoggedIn: false })
		expect(state.dialogProps?.returnHref).toBeUndefined()
		await user.click(screen.getByRole("button", { name: "pick 10am" }))
		const href = new URL(state.dialogProps!.returnHref as string, "https://x.test")
		expect(href.pathname).toBe("/u/enp_1")
		expect(Object.fromEntries(href.searchParams)).toEqual({
			action: "book",
			purpose: "notarization",
			slot: "2026-11-17T02:00:00.000Z",
		})
	})

	it("lets the owner read the schedule but not book: no dialog, grid inert, a note", () => {
		const { container } = renderBooking(enp, { isOwner: true })
		expect(state.dialogProps).toBeNull()
		expect(container.querySelector("[inert]")).toContainElement(screen.getByTestId("grid"))
		expect(screen.getByText(/can.t book yourself/)).toBeInTheDocument()
	})
})

describe("PublicProfileBooking return from sign-in (action=book)", () => {
	beforeEach(() => {
		toastMessage.mockReset()
		toastError.mockReset()
		consumeIntent.mockReset()
		state.slotsCalls = []
		state.dialogProps = null
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: false,
			data: {
				timeZone: "Asia/Manila",
				slotDurationMinutes: 30,
				slots: ["2026-11-17T02:00:00.000Z", "2026-11-17T03:00:00.000Z"],
			},
		}
	})

	it("selects the tab from the purpose and reopens the dialog on a slot that is still open", async () => {
		state.intent = { action: "book", purpose: "consultation", slot: "2026-11-17T03:00:00.000Z" }
		renderBooking(enp, { initialPurpose: "notarization" })
		await waitFor(() => expect(screen.getByRole("dialog", { name: "booking" })).toBeInTheDocument())
		expect(screen.getByRole("tab", { name: "Consultation" })).toHaveAttribute(
			"aria-selected",
			"true"
		)
		// Same selection the grid builds, and the logged-in footer.
		expect(screen.getByRole("dialog")).toHaveTextContent(
			"2026-11-17T03:00:00.000Z|11:00 AM|true|consultation"
		)
		expect(toastMessage).not.toHaveBeenCalled()
		expect(consumeIntent).toHaveBeenCalledTimes(1)
		// It checks the slot against the same open-slots hook the grid uses.
		expect(
			state.slotsCalls.some(
				([id, opts]) => id === "enp_1" && (opts as { purpose: string }).purpose === "consultation"
			)
		).toBe(true)
	})

	it("shows the grid and a toast, and no dialog, when the slot is gone", async () => {
		state.intent = { action: "book", purpose: "notarization", slot: "2026-11-17T09:00:00.000Z" }
		renderBooking()
		await waitFor(() => expect(toastMessage).toHaveBeenCalledWith(SLOT_TAKEN_MESSAGE))
		expect(SLOT_TAKEN_MESSAGE).toBe("That time was just taken. Please pick another.")
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
		expect(screen.getByTestId("grid")).toBeInTheDocument()
		expect(consumeIntent).toHaveBeenCalledTimes(1)
	})

	it("treats a malformed or missing slot as gone", async () => {
		state.intent = { action: "book", purpose: "notarization", slot: null }
		renderBooking()
		await waitFor(() => expect(toastMessage).toHaveBeenCalledWith(SLOT_TAKEN_MESSAGE))
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("shows a generic error, not 'just taken', when the slot check itself fails", async () => {
		state.slots = { isPending: false, isFetching: false, isError: true, data: undefined }
		state.intent = { action: "book", purpose: "notarization", slot: "2026-11-17T02:00:00.000Z" }
		renderBooking()
		await waitFor(() => expect(toastError).toHaveBeenCalledWith(SLOT_CHECK_FAILED_MESSAGE))
		expect(toastMessage).not.toHaveBeenCalled()
		expect(consumeIntent).toHaveBeenCalled()
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("waits while the slots are still loading", () => {
		state.slots = { isPending: true, isFetching: true, isError: false, data: undefined }
		state.intent = { action: "book", purpose: "notarization", slot: "2026-11-17T02:00:00.000Z" }
		renderBooking()
		expect(toastMessage).not.toHaveBeenCalled()
		expect(consumeIntent).not.toHaveBeenCalled()
		expect(screen.queryByRole("dialog")).not.toBeInTheDocument()
	})

	it("only ever reads the grid's own query key (same profile and purpose)", () => {
		state.intent = null
		renderBooking()
		expect(
			state.slotsCalls.every(
				([id, opts]) => id === "enp_1" && (opts as { purpose: string }).purpose === "notarization"
			)
		).toBe(true)
	})
})

describe("PublicProfileBooking firm-context client", () => {
	it("says so in plain words instead of showing the grid or a raw error", () => {
		state.intent = null
		state.dialogProps = null
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: true,
			data: undefined,
			error: { code: "FORBIDDEN", status: 403 },
		}
		renderBooking(enp, { isLoggedIn: true })
		expect(
			screen.getByText("This professional can't be booked from your account.")
		).toBeInTheDocument()
		expect(screen.queryByTestId("grid")).not.toBeInTheDocument()
		expect(state.dialogProps).toBeNull()
	})

	it("lets a normal client (slots allowed) see the grid and no refusal", () => {
		state.intent = null
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: false,
			data: {
				timeZone: "Asia/Manila",
				slotDurationMinutes: 30,
				slots: ["2026-11-17T02:00:00.000Z"],
			},
		}
		renderBooking(enp, { isLoggedIn: true })
		expect(screen.getByTestId("grid")).toBeInTheDocument()
		expect(
			screen.queryByText("This professional can't be booked from your account.")
		).not.toBeInTheDocument()
	})

	it("refuses a firm-context client on a firm-member ENP's page in plain words, never for the guest", () => {
		const firmMemberEnp = { ...enp, id: "firm_member_enp" }
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: true,
			data: undefined,
			error: { code: "FORBIDDEN", status: 403 },
		}
		const { unmount } = renderBooking(firmMemberEnp, { isLoggedIn: true })
		expect(
			screen.getByText("This professional can't be booked from your account.")
		).toBeInTheDocument()
		expect(screen.queryByTestId("grid")).not.toBeInTheDocument()
		unmount()
		renderBooking(firmMemberEnp, { isLoggedIn: false })
		expect(screen.getByTestId("grid")).toBeInTheDocument()
	})

	it("does not apply to guests or to other errors", () => {
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: true,
			data: undefined,
			error: { code: "FORBIDDEN" },
		}
		renderBooking(enp, { isLoggedIn: false })
		expect(screen.getByTestId("grid")).toBeInTheDocument()
		state.slots = {
			isPending: false,
			isFetching: false,
			isError: true,
			data: undefined,
			error: { code: "INTERNAL_SERVER_ERROR" },
		}
		renderBooking(enp, { isLoggedIn: true })
		expect(screen.getAllByTestId("grid").length).toBeGreaterThan(0)
	})
})

describe("PublicProfileBooking when notarization is withdrawn on an open page (T-007)", () => {
	beforeEach(() => {
		state.intent = null
		state.dialogProps = null
	})

	it("collapses to consultation, drops a half-chosen slot, and says why", async () => {
		const user = userEvent.setup()
		const view = renderBooking()
		await user.click(screen.getByRole("button", { name: "pick 10am" }))
		expect(screen.getByRole("dialog", { name: "booking" })).toBeInTheDocument()

		// A refresh after the revoke brings the consultation-only offers.
		view.rerender(
			<PublicProfileBooking
				profile={{ ...enp, offers: { notarization: false, consultation: true } }}
				initialPurpose="notarization"
				isLoggedIn
				isOwner={false}
			/>
		)

		await waitFor(() =>
			expect(screen.getByTestId("grid")).toHaveAttribute("data-purpose", "consultation")
		)
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
		expect(screen.queryByRole("dialog", { name: "booking" })).not.toBeInTheDocument()
		expect(screen.getByRole("status")).toHaveTextContent(NOTARIZATION_WITHDRAWN_MESSAGE)
	})

	it("switches to consultation-only when the dialog's re-check finds notarization gone", async () => {
		const user = userEvent.setup()
		renderBooking()
		await user.click(screen.getByRole("button", { name: "pick 10am" }))
		expect(state.dialogProps?.purpose).toBe("notarization")
		// The page's own data still offers notarization (the 60 s cache); the re-check says no.
		const onWithdrawn = state.dialogProps?.onNotarizationWithdrawn as () => void
		act(() => onWithdrawn())
		await waitFor(() =>
			expect(screen.getByTestId("grid")).toHaveAttribute("data-purpose", "consultation")
		)
		expect(screen.queryByRole("tab")).not.toBeInTheDocument()
		expect(screen.queryByRole("dialog", { name: "booking" })).not.toBeInTheDocument()
		expect(screen.getByRole("status")).toHaveTextContent(NOTARIZATION_WITHDRAWN_MESSAGE)
	})

	it("says nothing for a lawyer who never offered notarization", () => {
		renderBooking(lawyer, { initialPurpose: "consultation" })
		expect(screen.queryByText(NOTARIZATION_WITHDRAWN_MESSAGE)).not.toBeInTheDocument()
	})
})
