import { fireEvent, render, screen, waitFor, within } from "@testing-library/react"
import { createPortal } from "react-dom"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentReviewRequest } from "@repo/contracts"

import { brand } from "@/core/brand/brand"
import { BILLING_ARRANGEMENT_CLIENT_NOTICE } from "@/features/appointments/components/quote-client-notice"

import { DocumentReviewQuoteDialog } from "./document-review-quote-dialog"

const ensureMutateAsync = vi.fn()
const acceptMutate = vi.fn()
const ensureMutation = { mutateAsync: ensureMutateAsync, isPending: false }

vi.mock("@/features/appointments/api/appointments.hooks", () => ({
	useAppointmentQuery: () => ({ data: undefined }),
	useBookingQuotePaymentStatusQuery: () => ({ data: undefined }),
}))

const viewport = vi.hoisted(() => ({ mobile: false }))
const paymentMock = vi.hoisted(() => ({
	proofSubmit: false,
	proofStatus: "awaiting_proof" as string,
}))

vi.mock("@/core/hooks/use-mobile", () => ({
	useIsMobile: () => viewport.mobile,
}))

vi.mock("@/features/appointments/components/booking-quote-payment-content", () => ({
	BookingQuotePaymentContent: ({
		actionsContainer,
		onAcceptCash,
		onConfirmed,
		variant,
	}: {
		actionsContainer?: HTMLElement | null
		onAcceptCash?: () => void
		onConfirmed?: () => void
		variant?: string
	}) => (
		<div data-testid="inline-payment" data-variant={variant ?? "default"}>
			Payment
			{actionsContainer && paymentMock.proofStatus === "submitted"
				? createPortal(
						<div
							role="status"
							data-proof-submit=""
							data-proof-waiting=""
							className="text-muted-foreground flex items-center gap-1.5 text-sm whitespace-nowrap"
						>
							Awaiting approval
						</div>,
						actionsContainer
					)
				: actionsContainer && paymentMock.proofSubmit
				? createPortal(
						<button type="submit" data-proof-submit="" className="h-12 rounded-xl text-base">
							Submit
						</button>,
						actionsContainer
					)
				: actionsContainer
					? createPortal(
							<>
								<button type="button" onClick={onConfirmed}>
									Continue
								</button>
								<button type="button" hidden onClick={onAcceptCash}>
									Pay cash
								</button>
							</>,
							actionsContainer
						)
					: null}
		</div>
	),
}))

vi.mock("@/features/edst/components/edst-quote-attach", () => ({
	EdstQuoteAttach: ({ count }: { count: number }) =>
		count > 0 ? <div data-testid="edst-attach">eDST ×{count}</div> : null,
}))

vi.mock("../api/document-review.hooks", () => ({
	useAcceptDocumentReviewQuoteMutation: () => ({ mutate: acceptMutate, isPending: false }),
	useSaveHybridParticipantsMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDeclineDocumentReviewQuoteMutation: () => ({ mutate: vi.fn(), isPending: false }),
	// Stable like react-query's result, so a re-render does not cancel the prepare effect.
	useEnsureDocumentReviewQuoteAppointmentMutation: () => ensureMutation,
}))

const requestFixture = {
	id: "rev_1",
	status: "quoted",
	sessionMode: "remote",
	appointmentPurpose: "notarization",
	quoteTotalPhp: 300,
	quoteNotes: null,
	quoteProposedSlots: [],
	quoteAppointmentId: null,
	expectedSessionSignerCount: 2,
	sessionSignerRoles: ["enp", "principal"],
	signingMode: "live",
	files: [
		{
			fileObjectId: "file_1",
			displayName: "Affidavit of Loss",
			documentType: "Affidavit of Loss",
			notarizationType: "acknowledgment",
			feePhp: 300,
			edstCount: 1,
			expectedSessionSignerCount: 2,
			sessionSignerRoles: ["enp", "principal"],
			signingMode: "live",
		},
	],
} as unknown as DocumentReviewRequest

describe("DocumentReviewQuoteDialog", () => {
	beforeEach(() => {
		vi.clearAllMocks()
		viewport.mobile = false
		paymentMock.proofSubmit = false
		paymentMock.proofStatus = "awaiting_proof"
		ensureMutateAsync.mockResolvedValue({ appointmentId: "apt_1" })
	})

	it("shows quotation and inline payment in the same dialog (no Pay now step)", async () => {
		render(<DocumentReviewQuoteDialog request={requestFixture} open onOpenChange={vi.fn()} />)

		expect(screen.getByRole("heading", { name: "Review notary quote" })).toBeVisible()
		expect(screen.getByText("Quotation for review")).toBeVisible()
		expect(screen.getByText("Platform fee")).toBeVisible()
		expect(screen.getByRole("button", { name: "Decline" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Pay now" })).not.toBeInTheDocument()
		expect(screen.queryByText(/Preparing your e-invoice/i)).not.toBeInTheDocument()
		expect(
			screen.getAllByText(
				/Paid platform fees, applicable eDST, and notarial service fees are non-refundable/i
			).length
		).toBeGreaterThan(0)
		expect(screen.queryByText(/my secretary/i)).not.toBeInTheDocument()
		expect(screen.getByText(/send me a message through/i)).toBeVisible()

		await waitFor(() => {
			expect(screen.getByTestId("inline-payment")).toBeVisible()
		})
	})

	it("shows a billing arrangement when the platform fee is ₱0", () => {
		const freeQuote = {
			...requestFixture,
			quoteTotalPhp: 0,
			quoteExternalPaidFeePhp: 1500,
			files: [
				{
					...requestFixture.files[0],
					feePhp: 0,
					edstCount: 1,
				},
			],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={freeQuote} open onOpenChange={vi.fn()} />)

		expect(
			screen.getByText(
				"Your notary reviewed your document. This quote is on a billing arrangement. Nothing is due on the platform. Accept to start the meeting immediately."
			)
		).toBeVisible()
		expect(screen.getByLabelText("Billing arrangement receipt")).toBeVisible()
		expect(screen.getByText("₱1,500")).toBeVisible()
		expect(screen.getByText(`Amount due on ${brand.shortName}`)).toBeVisible()
		expect(
			screen.queryByRole("button", { name: "Download billing arrangement as CSV" })
		).not.toBeInTheDocument()
		expect(
			screen.queryByRole("button", { name: "Download billing arrangement as PDF" })
		).not.toBeInTheDocument()
		expect(
			screen.getByText(
				"Your encrypted meeting is created as soon as you accept — no scheduling step."
			)
		).toBeVisible()
		expect(screen.getAllByText("Affidavit of Loss").length).toBeGreaterThanOrEqual(1)
		expect(screen.getAllByText("₱0").length).toBeGreaterThanOrEqual(1)
		expect(screen.getByText("Total: ₱0")).toBeVisible()
		expect(screen.getByTestId("edst-attach")).toHaveTextContent("eDST ×1")
		expect(screen.getByRole("button", { name: "Accept" })).toBeVisible()
		expect(screen.queryByRole("button", { name: "Pay now" })).not.toBeInTheDocument()
		expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
		expect(screen.queryByText(/proof of payment is uploaded/i)).not.toBeInTheDocument()
		expect(screen.queryByText(/eDST fees are non-refundable/i)).not.toBeInTheDocument()
	})

	it("keeps several waived documents free while the stamps stay attached", () => {
		const waived = {
			...requestFixture,
			quotePaymentChannel: "waived",
			quoteTotalPhp: 0,
			files: [
				{
					...requestFixture.files[0],
					fileObjectId: "file_1",
					displayName: "Affidavit of Loss",
					feePhp: 0,
					edstCount: 1,
					edstAmountPhp: 40,
				},
				{
					...requestFixture.files[0],
					fileObjectId: "file_2",
					displayName: "Special Power of Attorney",
					feePhp: 0,
					edstCount: 2,
					edstAmountPhp: 55,
				},
			],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={waived} open onOpenChange={vi.fn()} />)

		expect(screen.getByText("Platform due: ₱0")).toBeVisible()
		expect(screen.queryByText("Electronic Documentary Stamp Tax (eDST)")).not.toBeInTheDocument()
		expect(screen.queryByText(/₱-/)).not.toBeInTheDocument()
		expect(screen.getAllByTestId("edst-attach").map(stamp => stamp.textContent)).toEqual([
			"eDST ×1",
			"eDST ×2",
		])
	})

	it("does not subtract a waived document's eDST from a mixed quote", () => {
		const mixed = {
			...requestFixture,
			quoteTotalPhp: 380,
			quoteVatApplied: false,
			files: [
				{
					...requestFixture.files[0],
					fileObjectId: "file_1",
					displayName: "Affidavit of Loss",
					feePhp: 130,
					edstCount: 1,
					edstAmountPhp: 30,
				},
				{
					...requestFixture.files[0],
					fileObjectId: "file_2",
					displayName: "Waiver",
					feePhp: 0,
					edstCount: 3,
					edstAmountPhp: 80,
				},
				{
					...requestFixture.files[0],
					fileObjectId: "file_3",
					displayName: "Deed of Sale",
					feePhp: 250,
					edstCount: 1,
				},
			],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={mixed} open onOpenChange={vi.fn()} />)

		const row = (label: string) => screen.getByText(label).parentElement?.textContent ?? ""
		expect(row("ENP notarial act fee")).toContain("₱320")
		expect(row("Electronic Documentary Stamp Tax (eDST)")).toContain("₱60")
		expect(screen.queryByText("₱80")).not.toBeInTheDocument()
		expect(screen.queryByText(/₱-/)).not.toBeInTheDocument()
		expect(screen.getAllByTestId("edst-attach").map(stamp => stamp.textContent)).toEqual([
			"eDST ×1",
			"eDST ×3",
			"eDST ×1",
		])
	})

	it("hides peso figures for a billing arrangement and shows the internal-billing notice", () => {
		const arranged = {
			...requestFixture,
			quotePaymentChannel: "billing_arrangement",
			quoteTotalPhp: 1500,
			quoteExternalPaidFeePhp: 1500,
			files: [
				{
					...requestFixture.files[0],
					feePhp: 1500,
					edstCount: 1,
					edstAmountPhp: 30,
				},
			],
		} as unknown as DocumentReviewRequest

		render(<DocumentReviewQuoteDialog request={arranged} open onOpenChange={vi.fn()} />)

		expect(screen.getByText(BILLING_ARRANGEMENT_CLIENT_NOTICE)).toBeVisible()
		expect(
			screen.queryByText(
				"This quote is covered by your billing arrangement. Nothing is due on the platform."
			)
		).not.toBeInTheDocument()
		expect(screen.queryByText(/₱/)).not.toBeInTheDocument()
		expect(screen.queryByText("Quotation for review")).not.toBeInTheDocument()
		expect(screen.queryByText("Platform due: ₱0")).not.toBeInTheDocument()
		expect(screen.queryByLabelText("Billing arrangement receipt")).not.toBeInTheDocument()
		expect(screen.queryByTestId("edst-attach")).not.toBeInTheDocument()
		expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
		expect(screen.getByRole("button", { name: "Accept" })).toBeVisible()
	})

	describe("hybrid signing setup", () => {
		const hybridQuote = {
			...requestFixture,
			status: "quote_sent",
			sessionMode: "hybrid",
			clientAppearanceMode: "in_person",
			quoteAppointmentId: "apt_existing",
			hybridParticipants: [
				{ role: "witness", email: "wit@x.com", appearanceMode: "remote", modeEdited: false },
			],
			hybridSetupConfirmedAt: null,
			hybridSetupLockedAt: null,
		} as unknown as DocumentReviewRequest

		it("confirms the setup before showing payment, even when a quote appointment exists", async () => {
			const { rerender } = render(
				<DocumentReviewQuoteDialog request={hybridQuote} open onOpenChange={vi.fn()} />
			)
			expect(
				screen.getByText("Confirm the signing setup above to continue to payment.")
			).toBeVisible()
			expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
			expect(ensureMutateAsync).not.toHaveBeenCalled()

			fireEvent.click(screen.getByRole("checkbox", { name: "I confirm the signing setup" }))
			await waitFor(() =>
				expect(ensureMutateAsync).toHaveBeenCalledWith({
					id: "rev_1",
					confirmHybridSetup: true,
				})
			)
			// Still waiting on the server stamp: no payment screen yet.
			expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()

			rerender(
				<DocumentReviewQuoteDialog
					request={
						{
							...hybridQuote,
							hybridSetupConfirmedAt: "2026-10-17T00:00:00.000Z",
						} as unknown as DocumentReviewRequest
					}
					open
					onOpenChange={vi.fn()}
				/>
			)
			await waitFor(() => expect(screen.getByTestId("inline-payment")).toBeVisible())
		})

		it("unticks the confirmation when preparing payment fails so the user can retry", async () => {
			ensureMutateAsync.mockRejectedValueOnce(new Error("boom"))
			render(<DocumentReviewQuoteDialog request={hybridQuote} open onOpenChange={vi.fn()} />)
			const box = () => screen.getByRole("checkbox", { name: "I confirm the signing setup" })
			fireEvent.click(box())
			await waitFor(() => expect(ensureMutateAsync).toHaveBeenCalledTimes(1))
			await waitFor(() => expect(box()).not.toBeChecked())
			expect(
				screen.getByText("Confirm the signing setup above to continue to payment.")
			).toBeVisible()
			ensureMutateAsync.mockResolvedValue({ appointmentId: "apt_existing" })
			fireEvent.click(box())
			await waitFor(() => expect(ensureMutateAsync).toHaveBeenCalledTimes(2))
		})

		it("blocks a free accept until the setup is confirmed, then sends confirmHybridSetup", () => {
			const freeHybrid = {
				...hybridQuote,
				quoteTotalPhp: 0,
				files: [{ ...requestFixture.files[0], feePhp: 0 }],
			} as unknown as DocumentReviewRequest
			render(<DocumentReviewQuoteDialog request={freeHybrid} open onOpenChange={vi.fn()} />)
			const accept = screen.getByRole("button", { name: "Accept" })
			expect(accept).toBeDisabled()
			fireEvent.click(screen.getByRole("checkbox", { name: "I confirm the signing setup" }))
			expect(accept).not.toBeDisabled()
			fireEvent.click(accept)
			expect(acceptMutate).toHaveBeenCalledWith(
				{ id: "rev_1", confirmHybridSetup: true },
				expect.anything()
			)
		})

		it("shows payment straight away once the server already has the confirmation", async () => {
			render(
				<DocumentReviewQuoteDialog
					request={
						{
							...hybridQuote,
							hybridSetupConfirmedAt: "2026-10-17T00:00:00.000Z",
						} as unknown as DocumentReviewRequest
					}
					open
					onOpenChange={vi.fn()}
				/>
			)
			expect(screen.getByRole("checkbox", { name: "I confirm the signing setup" })).toBeChecked()
			await waitFor(() => expect(screen.getByTestId("inline-payment")).toBeVisible())
			expect(ensureMutateAsync).not.toHaveBeenCalled()
		})
	})

	it("shows per-party signing status and the client as principal, not the ENP", () => {
		render(
			<DocumentReviewQuoteDialog
				request={
					{
						...requestFixture,
						enpName: "New Testing",
						clientName: "clients Testing",
						signingMode: "pre_signed",
						files: [
							{
								...requestFixture.files[0],
								signingMode: "pre_signed",
								sessionSignerRoles: ["enp"],
								sessionSignerSlots: [],
								clientSigningDetails: {
									mode: "pre_signed",
									partyStructure: "multiple",
									principalCapacity: "individual",
									parties: [
										{
											partyIndex: 0,
											name: "clients Testing",
											role: "enp",
											signingStatus: "pre_signed",
											signedAt: "2026-10-01",
											signedLocation: "Manila",
										},
										{
											partyIndex: 1,
											name: "Ana Reyes",
											role: "witness",
											signingStatus: "to_sign",
											signedAt: null,
											signedLocation: null,
										},
									],
								},
							},
						],
					} as unknown as DocumentReviewRequest
				}
				open
				onOpenChange={vi.fn()}
			/>
		)

		expect(screen.getByText(/clients Testing — Principal — Manila/)).toBeVisible()
		expect(screen.getByText("Pre-signed")).toBeVisible()
		expect(screen.getByText("Unsigned")).toBeVisible()
		expect(screen.queryByText("ENP — New Testing")).not.toBeInTheDocument()
		expect(screen.queryByText("Signed")).not.toBeInTheDocument()
	})

	it("shows a removed document and its reason to the client", () => {
		render(
			<DocumentReviewQuoteDialog
				request={
					{
						...requestFixture,
						files: [
							...requestFixture.files,
							{
								fileObjectId: "file_removed",
								displayName: "Old SPA",
								documentType: "SPA",
								notarizationType: "acknowledgment",
								feePhp: 500,
								removedReason: "Duplicate upload",
							},
						],
					} as unknown as DocumentReviewRequest
				}
				open
				onOpenChange={vi.fn()}
			/>
		)

		expect(screen.getByText("Old SPA").className).toContain("line-through")
		expect(screen.getByText("Removed — Duplicate upload")).toBeVisible()
	})
	describe("mobile bottom sheet", () => {
		beforeEach(() => {
			viewport.mobile = true
		})

		const quoteSent = {
			...requestFixture,
			status: "quote_sent",
			enpName: "Notary Example",
			clientName: "Client Example",
			clientTimeDecision: "accept_client_time",
			files: [
				{
					...requestFixture.files[0],
					displayName: "Affidavit.pdf",
					sessionSignerSlots: [
						{ role: "enp", scheduledAt: "2026-12-04T05:30:00.000Z" },
						{ role: "principal", scheduledAt: "2026-12-04T05:30:00.000Z" },
					],
					clientSigningDetails: {
						parties: [{ name: "Client Example", role: "principal", signingStatus: "to_sign" }],
					},
				},
			],
		} as unknown as DocumentReviewRequest

		it("renders a sheet with handle, title and close, without the subtitle or meeting cards", async () => {
			const onOpenChange = vi.fn()
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={onOpenChange} />)

			const sheet = screen.getByTestId("review-quote-sheet")
			expect(within(sheet).getByTestId("review-quote-sheet-handle")).toBeInTheDocument()
			expect(within(sheet).getByText("Review notary quote")).toBeVisible()
			expect(
				screen.queryByText(/Your notary reviewed your document and proposed fees/i)
			).not.toBeInTheDocument()
			expect(
				screen.queryByText(/Your encrypted meeting is created as soon as payment succeeds/i)
			).not.toBeInTheDocument()
			expect(screen.queryByText("Scheduling confirmation")).not.toBeInTheDocument()
			expect(screen.queryByText(/Time left to pay/i)).not.toBeInTheDocument()

			expect(within(sheet).getByText("Affidavit.pdf")).toBeVisible()
			expect(within(sheet).getByText("₱300")).toBeVisible()
			expect(within(sheet).getByText("Document type")).toBeVisible()
			expect(within(sheet).getByText("Signing parties")).toBeVisible()
			expect(within(sheet).getByText("Unsigned")).toBeVisible()
			expect(within(sheet).getByText("Schedules")).toBeVisible()
			expect(within(sheet).getByText("ENP")).toBeVisible()
			expect(within(sheet).getByText("Notary Example")).toBeVisible()
			expect(within(sheet).getByText("Quotation for review")).toBeVisible()
			expect(within(sheet).getByText("Payment & cancellation policy")).toBeVisible()
			expect(within(sheet).queryByText(/Notary Example's payment/i)).not.toBeInTheDocument()
			expect(within(sheet).queryByText(/maxwell/i)).not.toBeInTheDocument()

			fireEvent.click(within(sheet).getByRole("button", { name: "Close" }))
			expect(onOpenChange).toHaveBeenCalledWith(false)

			await waitFor(() => {
				expect(screen.getByTestId("inline-payment")).toHaveAttribute("data-variant", "sheet")
			})
		})

		it("shows the total and wires Continue to the inline payment step", async () => {
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={vi.fn()} />)

			const sheet = screen.getByTestId("review-quote-sheet")
			expect(within(sheet).getByText("Total")).toBeVisible()
			expect(within(sheet).getByRole("button", { name: "Decline" })).toBeVisible()
			expect(within(sheet).queryByRole("button", { name: "Cancel" })).not.toBeInTheDocument()

			const slot = await screen.findByTestId("review-quote-sheet-actions")
			const continueButton = await within(slot).findByRole("button", { name: "Continue" })
			fireEvent.click(continueButton)
			expect(acceptMutate).toHaveBeenCalledWith(
				expect.objectContaining({ id: "rev_1", paymentMethod: "online" }),
				expect.any(Object)
			)
		})

		it("submit-proof state: Submit sits in the footer beside Decline and the total moves left", async () => {
			paymentMock.proofSubmit = true
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={vi.fn()} />)

			const slot = await screen.findByTestId("review-quote-sheet-actions")
			const submit = await within(slot).findByRole("button", { name: "Submit" })
			expect(submit).toHaveClass("rounded-xl", "h-12", "text-base")
			expect(submit).not.toHaveClass("rounded-full")
			expect(screen.getByRole("button", { name: "Decline" })).toHaveClass("rounded-xl", "h-12")
			expect(screen.queryByText(/Upload your proof of payment/)).not.toBeInTheDocument()
			const total = screen.getByTestId("review-quote-sheet-total")
			expect(total).toHaveTextContent("Total")
			expect(total.className).toContain(
				"group-has-[[data-proof-submit]]/sheet-footer:justify-start"
			)
			expect(total.closest(".group\\/sheet-footer")).not.toBeNull()
		})

		it("submitted proof: compact awaiting status beside the total, Decline full width", async () => {
			paymentMock.proofStatus = "submitted"
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={vi.fn()} />)

			const slot = await screen.findByTestId("review-quote-sheet-actions")
			const waiting = await within(slot).findByRole("status")
			expect(waiting).toHaveTextContent("Awaiting approval")
			expect(waiting).toHaveAttribute("data-proof-submit", "")
			expect(waiting).toHaveAttribute("data-proof-waiting", "")
			expect(waiting).toHaveClass("text-sm", "whitespace-nowrap")
			expect(waiting).not.toHaveClass("bg-muted", "rounded-xl", "h-12")
			expect(screen.queryByRole("button", { name: "Submit" })).not.toBeInTheDocument()
			expect(screen.queryByText(/Upload your proof of payment/)).not.toBeInTheDocument()
			expect(screen.queryByText("Waiting for your notary to approve your payment")).not.toBeInTheDocument()
			const decline = screen.getByRole("button", { name: "Decline" })
			expect(decline).toBeVisible()
			expect(decline).toHaveClass(
				"h-12",
				"w-full",
				"rounded-xl",
				"group-has-[[data-proof-waiting]]/sheet-footer:col-span-2"
			)
			const total = screen.getByTestId("review-quote-sheet-total")
			expect(total).toHaveTextContent("Total")
			expect(total.className).toContain(
				"group-has-[[data-proof-submit]]/sheet-footer:justify-start"
			)
			expect(total.className).toContain(
				"group-has-[[data-proof-waiting]]/sheet-footer:col-span-1"
			)
			expect(total.closest(".group\\/sheet-footer")).not.toBeNull()
		})

		it("rejected proof: footer shows Submit again, not the waiting status", async () => {
			paymentMock.proofSubmit = true
			paymentMock.proofStatus = "rejected"
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={vi.fn()} />)

			const slot = await screen.findByTestId("review-quote-sheet-actions")
			expect(await within(slot).findByRole("button", { name: "Submit" })).toBeVisible()
			expect(screen.queryByText("Awaiting approval")).not.toBeInTheDocument()
			expect(
				screen.queryByText("Waiting for your notary to approve your payment")
			).not.toBeInTheDocument()
			expect(screen.queryByText(/Upload your proof of payment/)).not.toBeInTheDocument()
			const decline = screen.getByRole("button", { name: "Decline" })
			expect(decline).toHaveClass("h-12", "rounded-xl")
			expect(screen.queryByRole("button", { name: "Submit" })?.parentElement).not.toBe(
				decline.parentElement
			)
		})

		it("routes a cash confirm from the sheet through the cash accept", async () => {
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={vi.fn()} />)

			const slot = await screen.findByTestId("review-quote-sheet-actions")
			const cash = await within(slot).findByText("Pay cash")
			fireEvent.click(cash)
			expect(acceptMutate).toHaveBeenCalledWith(
				expect.objectContaining({ id: "rev_1", paymentMethod: "cash" }),
				expect.any(Object)
			)
		})

		it("keeps decline: the left footer Decline opens the existing decline step", () => {
			render(<DocumentReviewQuoteDialog request={quoteSent} open onOpenChange={vi.fn()} />)

			fireEvent.click(screen.getByRole("button", { name: "Decline" }))
			expect(screen.getByText("Decline quote", { selector: "h2" })).toBeVisible()
			expect(screen.getByLabelText("Reason")).toBeVisible()
			expect(screen.getByRole("button", { name: "Decline quote" })).toBeVisible()
			fireEvent.click(screen.getByRole("button", { name: "Back" }))
			expect(screen.getByText("Review notary quote")).toBeVisible()
		})

		it("offers Accept in the footer for a ₱0 quote", () => {
			const freeQuote = {
				...quoteSent,
				quoteTotalPhp: 0,
				files: [{ ...quoteSent.files[0], feePhp: 0 }],
			} as unknown as DocumentReviewRequest
			render(<DocumentReviewQuoteDialog request={freeQuote} open onOpenChange={vi.fn()} />)

			fireEvent.click(screen.getByRole("button", { name: "Accept" }))
			expect(acceptMutate).toHaveBeenCalledWith(
				expect.objectContaining({ id: "rev_1" }),
				expect.any(Object)
			)
			expect(screen.queryByTestId("inline-payment")).not.toBeInTheDocument()
		})
	})
})
