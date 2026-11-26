import { render, waitFor } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { ClientAppointmentLifecycleNotifier } from "./client-appointment-lifecycle-notifier"

const mocks = vi.hoisted(() => ({
	invalidateQueries: vi.fn(),
	handlers: new Map<string, (payload: unknown) => void>(),
	push: vi.fn(),
	toastMessage: vi.fn(),
	getAppointment: vi.fn(),
}))

vi.mock("next/navigation", () => ({
	useRouter: () => ({ push: mocks.push }),
	usePathname: () => "/dashboard",
}))

vi.mock("@tanstack/react-query", () => ({
	useQueryClient: () => ({ invalidateQueries: mocks.invalidateQueries }),
}))

vi.mock("sonner", () => ({
	toast: { message: (...args: unknown[]) => mocks.toastMessage(...args) },
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {
		appointment: {
			list: { key: () => ["appointment", "list"] },
			get: { key: ({ input }: { input: { id: string } }) => ["appointment", "get", input.id] },
		},
		documentReviewRequest: { key: () => ["document-review"] },
	},
	orpcClient: {
		appointment: { get: (...args: unknown[]) => mocks.getAppointment(...args) },
	},
}))

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: vi.fn((event: string, handler: (payload: unknown) => void) => {
		mocks.handlers.set(event, handler)
		return () => mocks.handlers.delete(event)
	}),
}))

describe("ClientAppointmentLifecycleNotifier reschedule toast", () => {
	afterEach(() => {
		mocks.handlers.clear()
		mocks.invalidateQueries.mockReset()
		mocks.push.mockReset()
		mocks.toastMessage.mockReset()
		mocks.getAppointment.mockReset()
	})

	it("toasts Meeting rescheduled for the client and invalidates appointment queries", async () => {
		mocks.getAppointment.mockResolvedValue({
			title: "A-DEED OF ABSOLUTE SALE",
			appointmentPurpose: "notarization",
			scheduledAt: "2026-11-12T02:00:00.000Z",
			sessionSignerSlots: [{ role: "principal", scheduledAt: "2026-11-12T02:00:00.000Z" }],
			status: "confirmed",
		})

		render(<ClientAppointmentLifecycleNotifier />)

		mocks.handlers.get("appointments:updated")?.({
			appointmentId: "apt_reschedule_toast_1",
			status: "confirmed",
			reason: "rescheduled",
		})

		await waitFor(() => {
			expect(mocks.toastMessage).toHaveBeenCalled()
		})

		const [title, options] = mocks.toastMessage.mock.calls[0] as [
			string,
			{ description: string; action: { label: string; onClick: () => void }; id: string },
		]
		expect(title).toBe("Meeting rescheduled")
		expect(options.id).toBe("appointment-rescheduled-apt_reschedule_toast_1")
		expect(options.description).toMatch(/A-DEED OF ABSOLUTE SALE/)
		expect(options.description).toMatch(/10:00\s*AM/i)
		expect(options.action.label).toBe("Open")
		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["appointment", "get", "apt_reschedule_toast_1"],
		})
		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["appointment", "list"],
		})

		options.action.onClick()
		expect(mocks.push).toHaveBeenCalledWith("/appointments/apt_reschedule_toast_1")
	})

	it("does not toast a confirmed update without a reschedule reason", () => {
		render(<ClientAppointmentLifecycleNotifier />)

		mocks.handlers.get("appointments:updated")?.({
			appointmentId: "apt_confirmed_no_reason",
			status: "confirmed",
		})

		expect(mocks.toastMessage).not.toHaveBeenCalled()
		expect(mocks.getAppointment).not.toHaveBeenCalled()
	})

	it("toasts Quote ready when the ENP sends a booking quote", async () => {
		mocks.getAppointment.mockResolvedValue({
			title: "SPA Notarization",
			status: "quote_sent",
		})

		render(<ClientAppointmentLifecycleNotifier />)

		mocks.handlers.get("appointments:updated")?.({
			appointmentId: "apt_quote_toast_1",
			status: "quote_sent",
		})

		await waitFor(() => {
			expect(mocks.toastMessage).toHaveBeenCalled()
		})

		const [title, options] = mocks.toastMessage.mock.calls[0] as [
			string,
			{ description: string; action: { label: string; onClick: () => void }; id: string },
		]
		expect(title).toBe("Quote ready")
		expect(options.id).toBe("appointment-quote-apt_quote_toast_1")
		expect(options.description).toMatch(/SPA Notarization/)
		expect(options.action.label).toBe("Review quote")
		expect(mocks.invalidateQueries).toHaveBeenCalledWith({
			queryKey: ["appointment", "get", "apt_quote_toast_1"],
		})

		options.action.onClick()
		expect(mocks.push).toHaveBeenCalledWith("/appointments/apt_quote_toast_1")
	})

	it("does not toast the same reschedule event twice", async () => {
		mocks.getAppointment.mockResolvedValue({
			title: "SPA",
			appointmentPurpose: "notarization",
			scheduledAt: "2026-11-12T02:00:00.000Z",
			sessionSignerSlots: [],
		})

		render(<ClientAppointmentLifecycleNotifier />)
		const payload = {
			appointmentId: "apt_reschedule_dedupe",
			status: "confirmed",
			reason: "rescheduled",
		}
		mocks.handlers.get("appointments:updated")?.(payload)
		mocks.handlers.get("appointments:updated")?.(payload)

		await waitFor(() => {
			expect(mocks.toastMessage).toHaveBeenCalledTimes(1)
		})
	})
})
