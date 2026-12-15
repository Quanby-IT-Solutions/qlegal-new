import { render, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { AdminSecretaryLogsContent, toSecretaryLogsInput } from "./admin-secretary-logs-content"

const logsState = vi.hoisted(() => ({
	data: undefined as unknown,
	isPending: false,
	isError: false,
	error: null as unknown,
	refetch: vi.fn(),
}))
const lastInput = vi.hoisted(() => ({ value: null as unknown }))

vi.mock("@/features/admin/api/admin.hooks", () => ({
	useAdminSecretaryLogsQuery: (input: unknown) => {
		lastInput.value = input
		return logsState
	},
}))

const item = {
	id: "log-1",
	occurredAt: "2026-12-15T02:30:00.000Z",
	secretary: { id: "sec-a", name: "Ana Secretary", email: "ana@firm.ph" },
	action: "Sent a quote to the client",
	category: "quotes",
	eventType: "secretary_activity.quotes",
	enp: { id: "enp-1", name: "Atty. One", email: null },
	target: "Client Carla Client · Request req-1234…",
	details: [{ label: "Operation", value: "documentReviewRequest.sendQuote" }],
}

describe("AdminSecretaryLogsContent", () => {
	beforeEach(() => {
		logsState.isPending = false
		logsState.isError = false
		logsState.data = {
			items: [item],
			total: 1,
			page: 1,
			limit: 25,
			secretaries: [item.secretary],
			enps: [item.enp],
		}
	})

	it("lists each secretary action as a stacked row with Manila time, ENP and target", async () => {
		const { container } = render(<AdminSecretaryLogsContent />)

		expect(screen.getByText("Sent a quote to the client")).toBeInTheDocument()
		expect(screen.getByText("Ana Secretary")).toBeInTheDocument()
		expect(screen.getByText(/for Atty\. One/)).toBeInTheDocument()
		expect(screen.getByText("Client Carla Client · Request req-1234…")).toBeInTheDocument()
		// 02:30 UTC is 10:30 in Asia/Manila.
		expect(screen.getByRole("list", { name: "Secretary actions" }).textContent).toMatch(/10:30/)
		expect(screen.getByText("Times are shown in Asia/Manila.")).toBeInTheDocument()
		// Mobile rule: no table that could scroll sideways.
		expect(container.querySelector("table")).toBeNull()

		expect(screen.queryByText("documentReviewRequest.sendQuote")).not.toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Details" }))
		expect(screen.getByText("documentReviewRequest.sendQuote")).toBeInTheDocument()
		expect(screen.getByText("ana@firm.ph")).toBeInTheDocument()
	})

	it("asks the server for the first page, newest first, with no filters", () => {
		render(<AdminSecretaryLogsContent />)
		expect(lastInput.value).toEqual({ page: 1, limit: 25 })
	})

	it("sends date filters to the server and resets to page 1", async () => {
		render(<AdminSecretaryLogsContent />)
		const from = screen.getByLabelText("From")
		await userEvent.type(from, "2026-12-01")
		expect(lastInput.value).toEqual(expect.objectContaining({ page: 1, from: "2026-12-01" }))
	})

	it("maps filter selections to the list input", () => {
		expect(
			toSecretaryLogsInput(
				{
					secretaryUserId: "sec-a",
					category: "notarial_book",
					enpUserId: "all",
					from: "",
					to: "2026-12-15",
				},
				3
			)
		).toEqual({
			page: 3,
			limit: 25,
			secretaryUserId: "sec-a",
			category: "notarial_book",
			to: "2026-12-15",
		})
	})

	it("shows an empty state and the error message", () => {
		logsState.data = { items: [], total: 0, page: 1, limit: 25, secretaries: [], enps: [] }
		const { unmount } = render(<AdminSecretaryLogsContent />)
		expect(screen.getByText("No secretary actions recorded yet.")).toBeInTheDocument()
		unmount()

		logsState.data = undefined
		logsState.isError = true
		logsState.error = new Error("Only sub-organization admins can manage secretaries")
		render(<AdminSecretaryLogsContent />)
		expect(screen.getByRole("alert")).toHaveTextContent("Only sub-organization admins")
	})

	it("pages through long logs", async () => {
		logsState.data = {
			items: [item],
			total: 60,
			page: 1,
			limit: 25,
			secretaries: [],
			enps: [],
		}
		render(<AdminSecretaryLogsContent />)
		expect(screen.getByText("Page 1 of 3")).toBeInTheDocument()
		await userEvent.click(screen.getByRole("button", { name: "Next" }))
		expect(lastInput.value).toEqual(expect.objectContaining({ page: 2 }))
	})
})
