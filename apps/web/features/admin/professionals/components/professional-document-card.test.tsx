import { act, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { documentErrorFrom, ProfessionalDocumentCard } from "./professional-document-card"

const state = vi.hoisted(() => ({
	mutate: vi.fn(),
}))

vi.mock("@/features/admin/professionals/api/professionals.hooks", () => ({
	useProfessionalDocumentAccessMutation: () => ({ mutate: state.mutate, isPending: false }),
}))

const file = {
	index: 0,
	fileName: "Commission-certificate.pdf",
	mime: "application/pdf",
	uploadedAt: "2026-11-01T03:00:00.000Z",
	available: true,
}

describe("ProfessionalDocumentCard (T-008 design §9)", () => {
	beforeEach(() => {
		state.mutate.mockReset()
	})
	afterEach(() => vi.useRealTimers())

	it("renders the dashed Not on file card with no buttons", () => {
		render(<ProfessionalDocumentCard userId="u1" slot="mcle_card" files={[]} />)
		expect(screen.getByText("MCLE card")).toBeInTheDocument()
		expect(screen.getByText("Not on file")).toBeInTheDocument()
		expect(screen.queryByRole("button")).not.toBeInTheDocument()
	})

	it("shows File unavailable for a deleted file", () => {
		render(
			<ProfessionalDocumentCard
				userId="u1"
				slot="ibp_card"
				files={[{ ...file, available: false }]}
			/>
		)
		expect(
			screen.getByText("File unavailable. It was removed or can't be found in storage.")
		).toBeInTheDocument()
		expect(screen.queryByRole("button", { name: /View/ })).not.toBeInTheDocument()
	})

	it("requests an inline link for View and an attachment for Download, never printing the URL", () => {
		state.mutate.mockImplementation((_input, opts) => {
			opts.onSuccess({
				url: "https://storage.invalid/signed?x=1",
				expiresAt: new Date(Date.now() + 60_000).toISOString(),
			})
		})
		render(<ProfessionalDocumentCard userId="u1" slot="commission_certificate" files={[file]} />)
		fireEvent.click(screen.getByRole("button", { name: "Download Commission-certificate.pdf" }))
		expect(state.mutate.mock.calls[0]![0]).toEqual({
			userId: "u1",
			slot: "commission_certificate",
			index: 0,
			disposition: "attachment",
		})
		fireEvent.click(screen.getByRole("button", { name: "View Commission-certificate.pdf" }))
		expect(state.mutate.mock.calls[1]![0]).toMatchObject({ disposition: "inline" })
		expect(document.body.textContent).not.toContain("storage.invalid")
	})

	it("shows the rate-limit countdown and the access error", () => {
		vi.useFakeTimers()
		state.mutate.mockImplementation((_input, opts) =>
			opts.onError({ code: "TOO_MANY_REQUESTS", data: { retryAfterSeconds: 3 } })
		)
		render(<ProfessionalDocumentCard userId="u1" slot="commission_certificate" files={[file]} />)
		fireEvent.click(screen.getByRole("button", { name: "View Commission-certificate.pdf" }))
		expect(screen.getByText("Too many requests. Try again in 3 seconds.")).toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Try again" })).toBeDisabled()
		for (let i = 0; i < 3; i++) {
			act(() => {
				vi.advanceTimersByTime(1000)
			})
		}
		expect(screen.getByRole("button", { name: "Try again" })).toBeEnabled()

		state.mutate.mockImplementation((_input, opts) => opts.onError({ code: "FORBIDDEN" }))
		fireEvent.click(screen.getByRole("button", { name: "Try again" }))
		expect(
			screen.getByText("Couldn't open this file. You may not have access any more.")
		).toBeInTheDocument()
	})

	it("maps errors", () => {
		expect(documentErrorFrom({ code: "GONE" }).kind).toBe("gone")
		expect(documentErrorFrom({ code: "TOO_MANY_REQUESTS" })).toEqual({
			kind: "rate_limited",
			retryAfter: 60,
		})
		expect(documentErrorFrom(new Error("x")).kind).toBe("access")
	})
})
