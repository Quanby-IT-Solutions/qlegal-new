import { fireEvent, render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { HybridSetupPanel } from "./hybrid-setup-panel"

const mutateAsync = vi.fn()
const toastError = vi.fn()

vi.mock("sonner", () => ({
	toast: { success: vi.fn(), error: (...args: unknown[]) => toastError(...args) },
}))

vi.mock("../api/document-review.hooks", () => ({
	useSaveHybridParticipantsMutation: () => ({ mutateAsync, isPending: false }),
}))

const witness = {
	role: "witness" as const,
	email: "wit@x.com",
	appearanceMode: "remote" as const,
	modeEdited: false,
}
const principal = {
	role: "principal" as const,
	email: "co@x.com",
	appearanceMode: "in_person" as const,
	modeEdited: true,
}

function makeRequest(patch: Partial<DocumentReviewRequest> = {}): DocumentReviewRequest {
	return {
		id: "rev_1",
		status: "quote_sent",
		sessionMode: "hybrid",
		clientAppearanceMode: "in_person",
		clientEmail: "client@x.com",
		hybridParticipants: [witness, principal],
		hybridSetupConfirmedAt: null,
		hybridSetupLockedAt: null,
		...patch,
	} as unknown as DocumentReviewRequest
}

describe("HybridSetupPanel", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		mutateAsync.mockResolvedValue(makeRequest())
	})

	it("client: unchecked confirm checkbox; ticking an unchanged setup calls onConfirmedChange(true)", () => {
		const onConfirmedChange = vi.fn()
		render(
			<HybridSetupPanel
				viewer="client"
				request={makeRequest()}
				onConfirmedChange={onConfirmedChange}
			/>
		)
		const box = screen.getByRole("checkbox", { name: "I confirm the signing setup" })
		expect(box).not.toBeChecked()
		fireEvent.click(box)
		expect(onConfirmedChange).toHaveBeenLastCalledWith(true)
		expect(mutateAsync).not.toHaveBeenCalled()
		expect(box).toBeChecked()
	})

	it("client: ticking an edited setup saves it with confirm: true first", async () => {
		const onConfirmedChange = vi.fn()
		render(
			<HybridSetupPanel
				viewer="client"
				request={makeRequest()}
				onConfirmedChange={onConfirmedChange}
			/>
		)
		fireEvent.change(screen.getByLabelText(/participant 1 email/i), {
			target: { value: "new@x.com" },
		})
		expect(onConfirmedChange).toHaveBeenLastCalledWith(false)
		fireEvent.click(screen.getByRole("checkbox", { name: "I confirm the signing setup" }))
		await waitFor(() => expect(onConfirmedChange).toHaveBeenLastCalledWith(true))
		expect(mutateAsync).toHaveBeenCalledWith({
			id: "rev_1",
			clientAppearanceMode: "in_person",
			participants: [{ ...witness, email: "new@x.com" }, principal],
			confirm: true,
		})
	})

	it("client: unticking and editing a row clears the confirmation", () => {
		const onConfirmedChange = vi.fn()
		render(
			<HybridSetupPanel
				viewer="client"
				request={makeRequest({ hybridSetupConfirmedAt: "2026-10-01T00:00:00.000Z" })}
				onConfirmedChange={onConfirmedChange}
			/>
		)
		const box = screen.getByRole("checkbox", { name: "I confirm the signing setup" })
		expect(box).toBeChecked()
		fireEvent.click(box)
		expect(onConfirmedChange).toHaveBeenLastCalledWith(false)
		fireEvent.click(box)
		expect(onConfirmedChange).toHaveBeenLastCalledWith(true)
		fireEvent.change(screen.getByLabelText(/participant 2 mode/i), {
			target: { value: "remote" },
		})
		expect(onConfirmedChange).toHaveBeenLastCalledWith(false)
		expect(box).not.toBeChecked()
	})

	it("client: shows the server error and stays unconfirmed when the save is refused", async () => {
		mutateAsync.mockRejectedValueOnce(new Error("A payment is already in progress."))
		const onConfirmedChange = vi.fn()
		render(
			<HybridSetupPanel
				viewer="client"
				request={makeRequest()}
				onConfirmedChange={onConfirmedChange}
			/>
		)
		fireEvent.click(screen.getByRole("button", { name: /remove participant 2/i }))
		const box = screen.getByRole("checkbox", { name: "I confirm the signing setup" })
		fireEvent.click(box)
		await waitFor(() => expect(toastError).toHaveBeenCalledWith("A payment is already in progress."))
		expect(onConfirmedChange).not.toHaveBeenCalledWith(true)
		expect(box).not.toBeChecked()
	})

	it("locked: no editor, no checkbox, read-only Hybrid badges", () => {
		render(
			<HybridSetupPanel
				viewer="client"
				request={makeRequest({ hybridSetupLockedAt: "2026-10-02T00:00:00.000Z" })}
			/>
		)
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
		expect(screen.queryByLabelText(/participant 1 email/i)).not.toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /add witness/i })).not.toBeInTheDocument()
		expect(screen.getByText("wit@x.com")).toBeVisible()
		expect(screen.getAllByText("Hybrid - REN").length).toBeGreaterThanOrEqual(1)
		expect(screen.getAllByText("Hybrid - IEN").length).toBeGreaterThanOrEqual(1)
	})

	it("client: hides the confirm checkbox when there are no participants, shows it once one is added", () => {
		render(<HybridSetupPanel viewer="client" request={makeRequest({ hybridParticipants: [] })} />)
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
		fireEvent.click(screen.getByRole("button", { name: /add witness/i }))
		expect(screen.getByRole("checkbox")).toBeVisible()
	})

	it("client: pending review is read-only (no checkbox until the quote is sent)", () => {
		render(<HybridSetupPanel viewer="client" request={makeRequest({ status: "pending" })} />)
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
		expect(screen.queryByLabelText(/participant 1 email/i)).not.toBeInTheDocument()
	})

	it("shows the client's own mode with its Hybrid label", () => {
		render(
			<HybridSetupPanel
				viewer="enp"
				request={makeRequest({ hybridSetupLockedAt: "2026-10-02T00:00:00.000Z" })}
			/>
		)
		expect(screen.getByText(/client appears/i)).toBeVisible()
	})

	it("enp: lists participants in the editor with a Save button that saves the draft", async () => {
		render(<HybridSetupPanel viewer="enp" request={makeRequest({ status: "pending" })} />)
		expect(screen.queryByRole("checkbox")).not.toBeInTheDocument()
		expect(screen.getByLabelText(/participant 1 email/i)).toHaveValue("wit@x.com")
		const save = screen.getByRole("button", { name: /save setup/i })
		expect(save).toBeDisabled()
		fireEvent.click(screen.getByRole("button", { name: /add witness/i }))
		expect(save).toBeDisabled()
		fireEvent.change(screen.getByLabelText(/participant 3 email/i), {
			target: { value: "third@x.com" },
		})
		expect(save).not.toBeDisabled()
		fireEvent.click(save)
		await waitFor(() =>
			expect(mutateAsync).toHaveBeenCalledWith({
				id: "rev_1",
				clientAppearanceMode: "in_person",
				participants: [
					witness,
					principal,
					{ role: "witness", email: "third@x.com", appearanceMode: "remote", modeEdited: false },
				],
			})
		)
	})

	it("enp: reports draft state so the quote can be gated", () => {
		const onDraftChange = vi.fn()
		render(
			<HybridSetupPanel
				viewer="enp"
				request={makeRequest({ status: "pending" })}
				onDraftChange={onDraftChange}
			/>
		)
		expect(onDraftChange).toHaveBeenLastCalledWith({ dirty: false, valid: true })
		fireEvent.change(screen.getByLabelText(/participant 1 email/i), { target: { value: "" } })
		expect(onDraftChange).toHaveBeenLastCalledWith({ dirty: true, valid: false })
	})
})
