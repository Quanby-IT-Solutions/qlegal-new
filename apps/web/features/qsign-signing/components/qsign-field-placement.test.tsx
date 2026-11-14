import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QSIGN_BACKDROP_TIMEOUT_MS } from "../lib/backdrop-failure"
import { QSIGN_PDF_WORKER_SRC } from "../lib/pdf-worker"
import { PLACEMENT_FROZEN_MESSAGE } from "../lib/signing-ui-data-source"
import { QsignFieldPlacement, QsignPlacementDialog } from "./qsign-field-placement"

const { getSigningDocument, listSigningFields, replaceSigningFields, getNotarialBackdrop } =
	vi.hoisted(() => ({
		getSigningDocument: vi.fn(),
		listSigningFields: vi.fn(),
		replaceSigningFields: vi.fn(),
		getNotarialBackdrop: vi.fn(),
	}))

vi.mock("@/services/orpc/client", () => ({
	orpcClient: {
		qsignSigning: {
			getSigningDocument,
			listSigningFields,
			replaceSigningFields,
			getNotarialBackdrop,
		},
	},
}))

vi.mock("@/core/components/ui/sonner", () => ({
	Toaster: () => <div data-testid="placement-toaster" />,
}))

vi.mock("@repo/signing-ui", () => ({
	FieldPlacementEditor: ({
		dataSource,
		documentId,
		documentUrl,
		workerSrc,
		recipients,
		fieldablePageCount,
		onDocumentUnavailable,
	}: {
		onDocumentUnavailable?: () => void
		dataSource: {
			saveFields: (id: string, fields: unknown[]) => Promise<void>
		}
		documentId: string
		documentUrl: string
		workerSrc?: string
		recipients: { id: string; name: string }[]
		fieldablePageCount?: number
	}) => (
		<div
			data-testid="field-placement-editor"
			data-worker={workerSrc}
			data-url={documentUrl}
			data-fieldable={fieldablePageCount ?? ""}
		>
			<span>{recipients.map(recipient => recipient.name).join(", ")}</span>
			<button type="button" onClick={() => onDocumentUnavailable?.()}>
				Viewer lost the document
			</button>
			<button
				type="button"
				onClick={() => {
					const recipientId = recipients[0]?.id
					void dataSource
						.saveFields(documentId, [
							{
								id: "local-1",
								type: "SIGNATURE",
								label: "Sign",
								pageNumber: 1,
								x: 12,
								y: 24,
								width: 160,
								height: 48,
								signed: false,
								rotation: 0,
								recipientId,
								required: true,
								options: [],
							},
						])
						.catch(() => undefined)
				}}
			>
				Save fields
			</button>
		</div>
	),
	recipientColorAt: () => "#3B82F6",
}))

const quicksignScope = { kind: "quicksign" as const, quicksignProjectId: "qs-1" }
const signers = [
	{
		id: "signer-1",
		name: "Elena Cruz",
		email: "elena@example.com",
		role: "principal" as const,
	},
]

function renderPlacement() {
	return render(
		<QsignFieldPlacement scope={quicksignScope} signers={signers} documentName="Affidavit.pdf" />
	)
}

describe("QsignFieldPlacement", () => {
	beforeEach(() => {
		getSigningDocument.mockReset()
		listSigningFields.mockReset()
		replaceSigningFields.mockReset()
		getNotarialBackdrop.mockReset()
		getSigningDocument.mockResolvedValue({ url: "https://files.example/affidavit.pdf" })
		listSigningFields.mockResolvedValue([])
		replaceSigningFields.mockResolvedValue({ fields: [], plotCompletedAt: null })
		getNotarialBackdrop.mockRejectedValue(new Error("no backdrop"))
	})

	it("mounts the editor on the signing-ui pdf.js worker and a toaster", async () => {
		renderPlacement()

		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-worker", QSIGN_PDF_WORKER_SRC)
		expect(editor).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
		expect(editor).toHaveAttribute("data-fieldable", "")
		expect(screen.getByTestId("placement-toaster")).toBeInTheDocument()
		expect(screen.getByText("Elena Cruz")).toBeInTheDocument()
	})

	it("a rejected backdrop shows the notice with its code and still shows the original PDF", async () => {
		getNotarialBackdrop.mockRejectedValue(
			Object.assign(new Error("The notary signature field does not match."), {
				code: "CONFLICT",
				status: 409,
				data: { code: "BACKDROP_LAYOUT_PIN_REFUSED" },
			})
		)
		renderPlacement()

		const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
		expect(notice).toHaveAttribute("data-code", "BACKDROP_LAYOUT_PIN_REFUSED")
		expect(notice).toHaveTextContent(
			"Preview unavailable: the notarial frame and certificate page could not be prepared (code BACKDROP_LAYOUT_PIN_REFUSED)."
		)
		expect(notice).toHaveTextContent("does not match any certificate layout")
		// Not blocked: the editor is on the plain document, with no page limit.
		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
		expect(editor).toHaveAttribute("data-fieldable", "")
	})

	it.each([
		[
			"PDF_ENCRYPTED",
			"password-protected, so it can't be shown or signed here. Upload an unlocked copy.",
		],
		["PDF_UNREADABLE", "could not be read as a PDF"],
		["PDF_NO_PAGES", "has no pages"],
		["BACKDROP_ORIGINAL_UNAVAILABLE", "could not be opened from storage"],
	])("%s never loads the original in the viewer and says why", async (code, text) => {
		getNotarialBackdrop.mockRejectedValue(
			Object.assign(new Error("server text"), { code: "BAD_REQUEST", status: 400, data: { code } })
		)
		const onClose = vi.fn()
		const user = userEvent.setup()
		render(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={signers}
				documentName="Affidavit.pdf"
				onClose={onClose}
			/>
		)

		const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
		expect(notice).toHaveAttribute("data-code", code)
		expect(notice).toHaveAttribute("role", "alert")
		expect(notice).toHaveTextContent(text)
		expect(notice).not.toHaveTextContent("original pages are shown below")
		expect(screen.queryByTestId("field-placement-editor")).toBeNull()
		const panel = screen.getByTestId("qsign-document-unavailable")
		expect(panel).toHaveTextContent("Signature fields can't be placed on this document")
		await user.click(within(panel).getByRole("button", { name: "Close" }))
		expect(onClose).toHaveBeenCalledTimes(1)
	})

	it("PDF_UNUSUAL_STRUCTURE still falls back to the original pages, which pdf.js opens", async () => {
		getNotarialBackdrop.mockRejectedValue(
			Object.assign(new Error("server text"), {
				code: "BAD_REQUEST",
				status: 400,
				data: { code: "PDF_UNUSUAL_STRUCTURE" },
			})
		)
		renderPlacement()
		await screen.findByTestId("qsign-backdrop-failure-notice")
		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
		expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()
	})

	it("a viewer that loses the document keeps the specific failure already shown", async () => {
		const user = userEvent.setup()
		getNotarialBackdrop.mockRejectedValue(
			Object.assign(new Error("server text"), {
				code: "BAD_REQUEST",
				status: 400,
				data: { code: "PDF_UNUSUAL_STRUCTURE" },
			})
		)
		renderPlacement()
		await screen.findByTestId("field-placement-editor")
		await user.click(screen.getByRole("button", { name: "Viewer lost the document" }))
		await waitFor(() => expect(getSigningDocument).toHaveBeenCalledTimes(2))
		expect(screen.getByTestId("qsign-backdrop-failure-notice")).toHaveAttribute(
			"data-code",
			"PDF_UNUSUAL_STRUCTURE"
		)
	})

	it("a viewer that loses the backdrop reports BACKDROP_UNAVAILABLE when no failure was shown", async () => {
		const user = userEvent.setup()
		vi.stubGlobal(
			"URL",
			Object.assign(URL, { createObjectURL: vi.fn(() => "blob:b"), revokeObjectURL: vi.fn() })
		)
		getNotarialBackdrop.mockResolvedValue({ pdfBase64: "AAAA", contentPageCount: 1 })
		renderPlacement()
		await screen.findByTestId("field-placement-editor")
		expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
		await user.click(screen.getByRole("button", { name: "Viewer lost the document" }))
		const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
		expect(notice).toHaveAttribute("data-code", "BACKDROP_UNAVAILABLE")
		vi.unstubAllGlobals()
	})

	describe("a backdrop request that never answers", () => {
		afterEach(() => vi.useRealTimers())

		it("is aborted after the cap, shows BACKDROP_TIMEOUT and falls back to the original PDF", async () => {
			vi.useFakeTimers()
			let signal: AbortSignal | undefined
			getNotarialBackdrop.mockImplementation(
				(_scope: unknown, options?: { signal?: AbortSignal }) => {
					signal = options?.signal
					return new Promise(() => undefined)
				}
			)
			renderPlacement()

			await vi.advanceTimersByTimeAsync(QSIGN_BACKDROP_TIMEOUT_MS - 1)
			expect(screen.getByText("Loading the document…")).toBeInTheDocument()
			expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()

			await vi.advanceTimersByTimeAsync(1)
			const notice = await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
			expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
			expect(notice).toHaveAttribute("role", "alert")
			expect(signal?.aborted).toBe(true)
			const editor = await vi.waitFor(() => screen.getByTestId("field-placement-editor"))
			expect(editor).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
			expect(screen.queryByText("Loading the document…")).toBeNull()
		})
	})

	it("an error with no code still shows the notice, with a generic code", async () => {
		getNotarialBackdrop.mockRejectedValue(new Error("no backdrop"))
		renderPlacement()
		const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
		expect(notice).toHaveAttribute("data-code", "BACKDROP_UNAVAILABLE")
	})

	it("shows no backdrop notice when the preview loads", async () => {
		vi.stubGlobal(
			"URL",
			Object.assign(URL, { createObjectURL: vi.fn(() => "blob:b"), revokeObjectURL: vi.fn() })
		)
		getNotarialBackdrop.mockResolvedValue({
			scope: quicksignScope,
			pdfBase64: btoa("composed-pdf"),
			pageCount: 3,
			contentPageCount: 2,
		})
		renderPlacement()
		await screen.findByTestId("field-placement-editor")
		expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
		vi.unstubAllGlobals()
	})

	it("renders the notarial backdrop and limits fieldable pages to the content", async () => {
		const createObjectURL = vi.fn(() => "blob:notarial-backdrop")
		const revokeObjectURL = vi.fn()
		vi.stubGlobal("URL", Object.assign(URL, { createObjectURL, revokeObjectURL }))
		getNotarialBackdrop.mockResolvedValue({
			scope: quicksignScope,
			pdfBase64: btoa("composed-pdf"),
			pageCount: 3,
			contentPageCount: 2,
		})

		const view = renderPlacement()

		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-url", "blob:notarial-backdrop")
		expect(editor).toHaveAttribute("data-fieldable", "2")
		expect(getNotarialBackdrop).toHaveBeenCalledWith(quicksignScope, {
			signal: expect.any(AbortSignal),
		})

		view.unmount()
		expect(revokeObjectURL).toHaveBeenCalledWith("blob:notarial-backdrop")
		vi.unstubAllGlobals()
	})

	it("tells the ENP which pages lose part of the frame, and why, while plotting (QUA-630 AC1)", async () => {
		vi.stubGlobal(
			"URL",
			Object.assign(URL, { createObjectURL: vi.fn(() => "blob:b"), revokeObjectURL: vi.fn() })
		)
		const message = "Page 2: The seal card was left off because the page is too small to hold it."
		getNotarialBackdrop.mockResolvedValue({
			scope: quicksignScope,
			pdfBase64: btoa("composed-pdf"),
			pageCount: 3,
			contentPageCount: 2,
			frameSkips: [
				{
					pageNumber: 2,
					part: "footer",
					code: "PAGE_TOO_SMALL",
					reason: "page cannot hold the notarial frame",
					message,
				},
			],
		})
		renderPlacement()
		await screen.findByTestId("field-placement-editor")
		const notice = await screen.findByTestId("qsign-frame-skip-notice")
		expect(notice).toHaveTextContent(message)
		expect(notice).toHaveTextContent("1 page will not get its full notarial frame.")
		vi.unstubAllGlobals()
	})

	it("shows no frame notice for a clean document", async () => {
		vi.stubGlobal(
			"URL",
			Object.assign(URL, { createObjectURL: vi.fn(() => "blob:b"), revokeObjectURL: vi.fn() })
		)
		getNotarialBackdrop.mockResolvedValue({
			scope: quicksignScope,
			pdfBase64: btoa("composed-pdf"),
			pageCount: 3,
			contentPageCount: 2,
			frameSkips: [],
		})
		renderPlacement()
		await screen.findByTestId("field-placement-editor")
		expect(screen.queryByTestId("qsign-frame-skip-notice")).toBeNull()
		vi.unstubAllGlobals()
	})

	it("saves through replaceSigningFields", async () => {
		const user = userEvent.setup()
		renderPlacement()
		await screen.findByTestId("field-placement-editor")

		await user.click(screen.getByRole("button", { name: "Save fields" }))

		await waitFor(() => {
			expect(replaceSigningFields).toHaveBeenCalledWith({
				scope: quicksignScope,
				fields: [
					{
						role: "principal",
						type: "signature",
						quicksignSignerId: "signer-1",
						signerUserId: null,
						label: "Sign",
						page: 1,
						x: 12,
						y: 24,
						width: 160,
						height: 48,
						rotation: 0,
					},
				],
			})
		})
	})

	it("locks the editor when replace returns 409 after the first signature", async () => {
		const user = userEvent.setup()
		replaceSigningFields.mockRejectedValueOnce({
			code: "CONFLICT",
			status: 409,
			message: "A field on this document is already signed, so the set cannot be replaced.",
		})
		renderPlacement()
		await screen.findByTestId("field-placement-editor")

		await user.click(screen.getByRole("button", { name: "Save fields" }))

		expect(await screen.findByText(PLACEMENT_FROZEN_MESSAGE)).toBeInTheDocument()
		expect(screen.getByTestId("placement-editor-frame")).toHaveAttribute("aria-disabled", "true")
	})

	it("leaves the editor unfrozen when replace returns 409 because signing is not in-house", async () => {
		const user = userEvent.setup()
		replaceSigningFields.mockRejectedValueOnce({
			code: "CONFLICT",
			status: 409,
			message: "This document is not using in-house signing in Notario.PH by Qlegal.",
		})
		renderPlacement()
		await screen.findByTestId("field-placement-editor")

		await user.click(screen.getByRole("button", { name: "Save fields" }))

		await waitFor(() => expect(replaceSigningFields).toHaveBeenCalled())
		expect(screen.queryByText(PLACEMENT_FROZEN_MESSAGE)).toBeNull()
		expect(screen.getByTestId("placement-editor-frame")).not.toHaveAttribute(
			"aria-disabled",
			"true"
		)
	})

	it("opens already locked when a field is signed", async () => {
		listSigningFields.mockResolvedValue([
			{
				id: "field-1",
				role: "principal",
				type: "signature",
				quicksignSignerId: "signer-1",
				signerUserId: null,
				label: "Sign",
				page: 1,
				x: 12,
				y: 24,
				width: 160,
				height: 48,
				rotation: 0,
				signed: true,
			},
		])
		renderPlacement()

		expect(await screen.findByText(PLACEMENT_FROZEN_MESSAGE)).toBeInTheDocument()
		expect(screen.getByTestId("placement-editor-frame")).toHaveAttribute("aria-disabled", "true")
	})
})

describe("QsignPlacementDialog", () => {
	beforeEach(() => {
		getSigningDocument.mockReset()
		listSigningFields.mockReset()
		replaceSigningFields.mockReset()
		getNotarialBackdrop.mockReset()
		getSigningDocument.mockResolvedValue({ url: "https://files.example/meeting.pdf" })
		listSigningFields.mockResolvedValue([])
		replaceSigningFields.mockResolvedValue({
			fields: [],
			plotCompletedAt: null,
		})
		getNotarialBackdrop.mockRejectedValue(new Error("no backdrop"))
	})

	it("stays open after an autosave and closes on Done", async () => {
		const user = userEvent.setup()
		const onOpenChange = vi.fn()
		const onSaved = vi.fn()
		replaceSigningFields.mockResolvedValue({
			fields: [],
			plotCompletedAt: "2026-11-11T12:00:00.000Z",
		})
		render(
			<QsignPlacementDialog
				open
				onOpenChange={onOpenChange}
				onSaved={onSaved}
				scope={{
					kind: "meeting",
					appointmentId: "apt-1",
					documentFileObjectId: "file-1",
				}}
				signers={[{ id: "user-1", name: "Ana", email: "ana@example.com", role: "witness" }]}
				documentName="Deed.pdf"
			/>
		)
		await screen.findByTestId("field-placement-editor")

		await user.click(screen.getByRole("button", { name: "Save fields" }))

		await waitFor(() => {
			expect(replaceSigningFields).toHaveBeenCalledWith(
				expect.objectContaining({
					scope: {
						kind: "meeting",
						appointmentId: "apt-1",
						documentFileObjectId: "file-1",
					},
					fields: [
						expect.objectContaining({ role: "witness", signerUserId: "user-1", type: "signature" }),
					],
				})
			)
		})
		expect(onSaved).toHaveBeenCalledWith(
			expect.objectContaining({ plotCompletedAt: "2026-11-11T12:00:00.000Z" })
		)
		expect(onOpenChange).not.toHaveBeenCalled()
		expect(screen.getByTestId("field-placement-editor")).toBeInTheDocument()

		await user.click(screen.getByRole("button", { name: "Done" }))
		expect(onOpenChange).toHaveBeenCalledWith(false)
	})
})
