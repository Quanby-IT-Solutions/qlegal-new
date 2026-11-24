"use client"

import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

import { enpReviewSigningFields } from "../lib/signing-party-status"
import { EnpReviewDocumentDialog } from "./enp-review-document-dialog"

const { useDocumentReviewClientKycIdQuery } = vi.hoisted(() => ({
	useDocumentReviewClientKycIdQuery: vi.fn(),
}))

vi.mock("../api/document-review.hooks", () => ({
	useDocumentReviewClientKycIdQuery,
}))

vi.mock("@/env", () => ({
	env: { NEXT_PUBLIC_API_BASE_URL: "https://api.test" },
}))

describe("EnpReviewDocumentDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		useDocumentReviewClientKycIdQuery.mockReturnValue({
			data: {
				clientName: "Maya Cruz",
				governmentIdType: "Philippine National ID",
				front: {
					fileObjectId: "f1",
					contentType: "image/jpeg",
					url: "https://cdn.example.com/front.jpg",
					expiresInSeconds: 900,
				},
				back: null,
			},
			isLoading: false,
			isError: false,
		})
		vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:mock-pdf")
		vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => undefined)
		vi.spyOn(window, "open").mockImplementation(() => null)
		vi.stubGlobal(
			"fetch",
			vi.fn().mockResolvedValue({
				ok: true,
				blob: async () => new Blob(["%PDF"], { type: "application/pdf" }),
			})
		)
	})

	it("opens an in-app dialog with PDF iframe and KYC panel (no window.open)", async () => {
		const user = userEvent.setup()

		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{ fileObjectId: "file_1", displayName: "Affidavit.pdf" }}
				showClientKyc
			/>
		)

		expect(window.open).not.toHaveBeenCalled()
		expect(screen.getByRole("heading", { name: "Affidavit.pdf" })).toBeVisible()

		await waitFor(() => {
			expect(screen.getByTitle("Document preview: Affidavit.pdf")).toHaveAttribute(
				"src",
				"blob:mock-pdf"
			)
		})

		expect(screen.getByText("Maya Cruz")).toBeVisible()
		expect(screen.getByText("Philippine National ID")).toBeVisible()
		expect(screen.getByAltText("Maya Cruz government ID front")).toHaveAttribute(
			"src",
			"https://cdn.example.com/front.jpg"
		)

		await user.click(screen.getByRole("button", { name: "Download PDF" }))
		expect(fetch).toHaveBeenCalledWith(
			"https://api.test/v1/files/file_1",
			expect.objectContaining({ credentials: "include" })
		)
	})

	it("shows a hybrid document's mode and each signer's mode in Review", () => {
		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{
					fileObjectId: "file_3",
					displayName: "Deed.pdf",
					notarizationMode: "hybrid",
					signingParties: [
						{ name: "Maya Cruz", appearanceMode: "in_person" },
						{ name: "Jose Reyes", role: "witness", appearanceMode: "remote" },
					],
				}}
				showClientKyc
			/>
		)
		expect(screen.getByText("Notarization mode: Hybrid")).toBeInTheDocument()
		expect(screen.getByText("IEN")).toBeInTheDocument()
		expect(screen.getByText("REN")).toBeInTheDocument()
	})

	it("shows an empty KYC state when no images are on file", async () => {
		useDocumentReviewClientKycIdQuery.mockReturnValue({
			data: {
				clientName: "Maya Cruz",
				governmentIdType: null,
				front: null,
				back: null,
			},
			isLoading: false,
			isError: false,
		})

		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{ fileObjectId: "file_1", displayName: "Deed.pdf" }}
				showClientKyc
			/>
		)

		await waitFor(() => {
			expect(screen.getByText(/No KYC ID image is on file/i)).toBeVisible()
		})
	})

	it("lists each party's Pre-signed or Unsigned status, party 0 as the principal", async () => {
		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{
					fileObjectId: "file_1",
					displayName: "Affidavit.pdf",
					signingMode: "pre_signed",
					signingParties: [
						{
							name: "Maya Cruz",
							signedAt: "2026-10-30",
							signedLocation: "Makati City",
							signingStatus: "pre_signed",
						},
						{ name: "Jose Reyes", signingStatus: "to_sign" },
					],
				}}
				showClientKyc
			/>
		)

		expect(screen.getByText("Signing parties")).toBeVisible()
		const items = screen.getAllByRole("listitem")
		expect(items).toHaveLength(2)
		expect(items[0]).toHaveTextContent(/Maya Cruz — Principal — Makati City — Oct 30, 2026/)
		expect(items[0]).toHaveTextContent("Pre-signed")
		expect(items[1]).toHaveTextContent(/Jose Reyes/)
		expect(items[1]).toHaveTextContent("Unsigned")
	})

	it("hides the signing list when no party has a status", () => {
		render(
			<EnpReviewDocumentDialog
				open
				onOpenChange={vi.fn()}
				reviewRequestId="rev_1"
				clientName="Maya Cruz"
				target={{ fileObjectId: "file_1", displayName: "Deed.pdf", signingParties: [] }}
				showClientKyc
			/>
		)

		expect(screen.queryByText("Signing parties")).not.toBeInTheDocument()
	})
})

describe("enpReviewSigningFields", () => {
	it("prefers the file's client signing mode, then the request's", () => {
		const parties = [{ name: "Maya Cruz", signingStatus: "pre_signed" }]
		expect(
			enpReviewSigningFields(
				{ clientSigningDetails: { parties }, clientSigningMode: "pre_signed" },
				"live"
			)
		).toEqual({ signingParties: parties, signingMode: "pre_signed", notarizationMode: null })
		expect(enpReviewSigningFields(null, "pre_signed")).toEqual({
			signingParties: [],
			signingMode: "pre_signed",
			notarizationMode: null,
		})
	})

	it("carries the file's own notarization mode", () => {
		const parties = [{ name: "Maya Cruz", appearanceMode: "remote" }]
		expect(
			enpReviewSigningFields({ clientSigningDetails: { parties, notarizationMode: "hybrid" } })
				.notarizationMode
		).toBe("hybrid")
	})
})
