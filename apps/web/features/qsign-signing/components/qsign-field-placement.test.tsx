import { render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { beforeEach, describe, expect, it, vi } from "vitest"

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
	}: {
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
		expect(getNotarialBackdrop).toHaveBeenCalledWith(quicksignScope)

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
