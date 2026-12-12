import { ORPCError } from "@orpc/client"
import { render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import {
	QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS,
	QSIGN_BACKDROP_TIMEOUT_MS,
} from "../lib/backdrop-failure"
import { QSIGN_PDF_WORKER_SRC } from "../lib/pdf-worker"
import { realProxyResetError } from "../lib/proxy-reset-error.test-support"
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

const backdropEnv = vi.hoisted(() => ({ timeoutMs: undefined as string | undefined }))

vi.mock("@/env", async importOriginal => {
	const actual = await importOriginal<{ env: object }>()
	return {
		...actual,
		env: new Proxy(actual.env, {
			get: (target, key) =>
				key === "NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS"
					? backdropEnv.timeoutMs
					: Reflect.get(target, key),
		}),
	}
})

/**
 * What the oRPC client throws when the Next proxy answers `Internal Server Error` as text/plain
 * after its ~30 s upstream limit (socket hang up): no `data.code`, the text under `data.body`.
 */
const plainTextProxy500 = () =>
	new ORPCError("INTERNAL_SERVER_ERROR", {
		status: 500,
		message: "Internal Server Error",
		data: {
			body: "Internal Server Error",
			status: 500,
			headers: { "content-type": "text/plain" },
		},
	})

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
		doneDisabled,
		doneDisabledReason,
		initialFieldType,
		onPreview,
		onDone,
		doneLabel,
		existingFields,
	}: {
		existingFields?: unknown[]
		onPreview?: () => void
		onDone?: () => void
		doneLabel?: string
		doneDisabled?: boolean
		doneDisabledReason?: string
		initialFieldType?: string | null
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
			data-done-disabled={String(doneDisabled)}
			data-done-reason={doneDisabledReason}
			data-initial-type={initialFieldType === null ? "none" : initialFieldType}
			data-existing={existingFields?.length ?? 0}
		>
			<span>{recipients.map(recipient => recipient.name).join(", ")}</span>
			{onPreview ? (
				<button type="button" onClick={onPreview}>
					Preview
				</button>
			) : null}
			{onDone ? (
				<button type="button" disabled={doneDisabled} onClick={onDone}>
					{doneLabel ?? "Done"}
				</button>
			) : null}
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
	fieldTypeLabel: (type: string) => (type === "SIGNATURE" ? "Signature" : type),
	numberRepeatedLabels: (labels: string[]) => labels,
	signerFieldLabel: ({ type, signerName }: { type: string; signerName?: string | null }) =>
		`${signerName} — ${type === "SIGNATURE" ? "Signature" : type}`,
	PdfViewerWithOverlay: ({
		fileUrl,
		fields,
	}: {
		fileUrl: string
		fields: {
			id: string
			label: string
			color?: string
			interactive?: boolean
			signed: boolean
			previewValue?: string
		}[]
	}) => (
		<div
			data-testid="qsign-pdf-viewer"
			data-url={fileUrl}
			data-fields={fields
				.map(
					field =>
						`${field.id}|${field.label}|${field.color ?? ""}|${field.interactive === false ? "ro" : "rw"}|${field.signed ? "signed" : "open"}|${field.previewValue?.startsWith("data:image") ? "sample" : "none"}`
				)
				.join(",")}
		/>
	),
	isServerOwnedField: (field: { purpose?: string | null }) => Boolean(field.purpose),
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
	it.each([
		["empty document", [], true],
		["only ENP signature", ["enp"], true],
		["only client signature", ["signer-1"], false],
		["ENP and client signatures", ["enp", "signer-1"], false],
		["only locked certificate for ENP plus client", ["enp-cert", "signer-1"], false],
	])("gates completion for %s", async (_name, signerIds, disabled) => {
		listSigningFields.mockResolvedValue(
			signerIds.map(id => {
				const isCert = id === "enp-cert"
				const isEnp = id === "enp" || isCert
				return {
					id: `field-${id}`,
					role: isEnp ? "notary" : "principal",
					type: "signature",
					quicksignSignerId: isCert ? "enp" : id,
					signerUserId: null,
					page: 1,
					x: 12,
					y: 24,
					width: 160,
					height: 48,
					rotation: 0,
					signed: false,
					purpose: isCert ? ("notary_certificate_signature" as const) : null,
				}
			})
		)
		render(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={[
					...signers,
					{ id: "enp", name: "Notary", email: "enp@example.com", role: "notary" },
				]}
				documentName="Affidavit.pdf"
				requireSignaturesToComplete
			/>
		)
		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-done-disabled", String(disabled))
		expect(editor).toHaveAttribute("data-initial-type", "none")
		expect(editor).toHaveAttribute(
			"data-done-reason",
			expect.stringContaining("every client who still needs to sign")
		)
	})

	beforeEach(() => {
		getSigningDocument.mockReset()
		listSigningFields.mockReset()
		replaceSigningFields.mockReset()
		getNotarialBackdrop.mockReset()
		backdropEnv.timeoutMs = undefined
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

	describe("preview", () => {
		function listedSignerField() {
			listSigningFields.mockResolvedValue([
				{
					id: "field-1",
					role: "principal",
					type: "signature",
					quicksignSignerId: "signer-1",
					signerUserId: null,
					page: 2,
					x: 12,
					y: 24,
					width: 160,
					height: 48,
					rotation: 0,
					signed: false,
					purpose: null,
				},
			])
		}

		it("the Preview button opens a read-only view with each placed field in its signer's colour", async () => {
			listedSignerField()
			const user = userEvent.setup()
			renderPlacement()
			await screen.findByTestId("field-placement-editor")
			expect(screen.queryByTestId("qsign-document-preview")).toBeNull()

			await user.click(screen.getByRole("button", { name: "Preview" }))

			const dialog = screen.getByTestId("qsign-document-preview")
			const viewer = within(dialog).getByTestId("qsign-pdf-viewer")
			expect(viewer).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
			// Read-only: not interactive, not signed, labelled with whose it is, in the editor's colour.
			expect(viewer).toHaveAttribute(
				"data-fields",
				expect.stringContaining("Elena Cruz — Signature|#3B82F6|ro|open|sample")
			)
			expect(within(dialog).getByText("Elena Cruz")).toBeInTheDocument()
		})

		it("shows the notarial backdrop the editor shows when there is one", async () => {
			listedSignerField()
			getNotarialBackdrop.mockResolvedValue({
				scope: quicksignScope,
				pdfBase64: Buffer.from("%PDF-1.4").toString("base64"),
				pageCount: 2,
				contentPageCount: 1,
			})
			vi.stubGlobal(
				"URL",
				Object.assign(URL, {
					createObjectURL: vi.fn(() => "blob:notarial-backdrop"),
					revokeObjectURL: vi.fn(),
				})
			)
			try {
				const user = userEvent.setup()
				renderPlacement()
				const editor = await screen.findByTestId("field-placement-editor")
				await waitFor(() => expect(editor).toHaveAttribute("data-url", "blob:notarial-backdrop"))
				await user.click(screen.getByRole("button", { name: "Preview" }))
				expect(
					within(screen.getByTestId("qsign-document-preview")).getByTestId("qsign-pdf-viewer")
				).toHaveAttribute("data-url", "blob:notarial-backdrop")
			} finally {
				vi.unstubAllGlobals()
			}
		})

		it("never gates completion: Complete plotting works without opening the preview", async () => {
			listedSignerField()
			const user = userEvent.setup()
			const onDone = vi.fn()
			render(
				<QsignFieldPlacement
					scope={quicksignScope}
					signers={signers}
					documentName="Affidavit.pdf"
					doneLabel="Complete plotting"
					requireSignaturesToComplete
					onDone={onDone}
				/>
			)
			const complete = await screen.findByRole("button", { name: "Complete plotting" })
			expect(screen.getByRole("button", { name: "Preview" })).toBeEnabled()
			expect(complete).toBeEnabled()

			await user.click(complete)

			expect(onDone).toHaveBeenCalledTimes(1)
			expect(screen.queryByTestId("qsign-document-preview")).toBeNull()
		})

		it("opening the preview does not change whether completion is allowed", async () => {
			// Nothing is plotted for the client yet, so completion is refused, preview or not.
			const user = userEvent.setup()
			render(
				<QsignFieldPlacement
					scope={quicksignScope}
					signers={signers}
					documentName="Affidavit.pdf"
					doneLabel="Complete plotting"
					requireSignaturesToComplete
					onDone={vi.fn()}
				/>
			)
			const complete = await screen.findByRole("button", { name: "Complete plotting" })
			expect(complete).toBeDisabled()

			await user.click(screen.getByRole("button", { name: "Preview" }))
			await user.click(
				within(screen.getByTestId("qsign-document-preview")).getByRole("button", {
					name: "Close preview",
				})
			)

			expect(screen.getByRole("button", { name: "Complete plotting" })).toBeDisabled()
		})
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

	it("the proxy's bare 500 after an upstream reset (the real oRPC error) shows BACKDROP_TIMEOUT with the original PDF", async () => {
		getNotarialBackdrop.mockRejectedValue(await realProxyResetError())
		renderPlacement()

		const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
		expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
		expect(notice).toHaveTextContent("Preview took too long")
		expect(notice).not.toHaveTextContent("BACKDROP_UNAVAILABLE")
		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
	})

	it("a plain-text 500 from the proxy shows BACKDROP_TIMEOUT, not BACKDROP_UNAVAILABLE, with the original PDF", async () => {
		getNotarialBackdrop.mockRejectedValue(plainTextProxy500())
		renderPlacement()

		const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
		expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
		expect(notice).toHaveAttribute("role", "alert")
		expect(notice).toHaveTextContent("Preview took too long")
		expect(notice).toHaveTextContent("Try again")
		expect(notice).not.toHaveTextContent("BACKDROP_UNAVAILABLE")
		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-url", "https://files.example/affidavit.pdf")
		expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()
	})

	describe("a backdrop request that never answers", () => {
		afterEach(() => vi.useRealTimers())

		const hang = () => {
			const seen: { signal?: AbortSignal } = {}
			getNotarialBackdrop.mockImplementation(
				(_scope: unknown, options?: { signal?: AbortSignal }) => {
					seen.signal = options?.signal
					return new Promise(() => undefined)
				}
			)
			return seen
		}

		it("gives up at 25 s by default, well under the ~30 s proxy limit", async () => {
			vi.useFakeTimers()
			const seen = hang()
			renderPlacement()

			await vi.advanceTimersByTimeAsync(24_999)
			expect(screen.getByText("Loading the document…")).toBeInTheDocument()
			expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
			expect(seen.signal?.aborted).toBe(false)

			await vi.advanceTimersByTimeAsync(1)
			const notice = await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
			expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
			expect(seen.signal?.aborted).toBe(true)
			expect(QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS).toBe(25_000)
		})

		it("honours NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS", async () => {
			vi.useFakeTimers()
			backdropEnv.timeoutMs = "8000"
			hang()
			renderPlacement()

			await vi.advanceTimersByTimeAsync(7_999)
			expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
			await vi.advanceTimersByTimeAsync(1)
			const notice = await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
			expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
		})

		it.each(["abc", "0", "-5", ""])("ignores the invalid override %j and keeps 25 s", async raw => {
			vi.useFakeTimers()
			backdropEnv.timeoutMs = raw
			hang()
			renderPlacement()

			await vi.advanceTimersByTimeAsync(24_999)
			expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
			await vi.advanceTimersByTimeAsync(1)
			await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
		})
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

	// T-012 T9: the ENP row is created on the first project load, so a refetch can swap the
	// synthetic notary id for the stored row's id while the editor is open.
	const withNotary = (notaryId: string, principalId = "signer-1") => [
		{ ...signers[0]!, id: principalId },
		{ id: notaryId, name: "Notary", email: "ENP@Example.com ", role: "notary" as const },
	]

	it("does not reload the document when only the notary signer id changes", async () => {
		const { rerender } = render(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={withNotary("synthetic-notary")}
				documentName="Affidavit.pdf"
			/>
		)
		await screen.findByTestId("field-placement-editor")
		expect(getSigningDocument).toHaveBeenCalledTimes(1)

		rerender(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={withNotary("notary-row-1")}
				documentName="Affidavit.pdf"
			/>
		)

		await screen.findByTestId("field-placement-editor")
		expect(getSigningDocument).toHaveBeenCalledTimes(1)
		expect(listSigningFields).toHaveBeenCalledTimes(1)
	})

	it("reloads fields when a non-notary signer changes, without reloading the document", async () => {
		const { rerender } = render(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={withNotary("notary-row-1")}
				documentName="Affidavit.pdf"
			/>
		)
		await screen.findByTestId("field-placement-editor")
		expect(getSigningDocument).toHaveBeenCalledTimes(1)
		expect(listSigningFields).toHaveBeenCalledTimes(1)

		rerender(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={withNotary("notary-row-1", "signer-2")}
				documentName="Affidavit.pdf"
			/>
		)

		await waitFor(() => expect(listSigningFields).toHaveBeenCalledTimes(2))
		expect(getSigningDocument).toHaveBeenCalledTimes(1)
	})
})

describe("Contract Affecting Land: fields the backdrop placed", () => {
	beforeEach(() => {
		getSigningDocument.mockReset()
		listSigningFields.mockReset()
		replaceSigningFields.mockReset()
		getNotarialBackdrop.mockReset()
		backdropEnv.timeoutMs = undefined
		getSigningDocument.mockResolvedValue({ url: "https://files.example/deed.pdf" })
		replaceSigningFields.mockResolvedValue({ fields: [], plotCompletedAt: null })
		vi.stubGlobal(
			"URL",
			Object.assign(URL, {
				createObjectURL: vi.fn(() => "blob:notarial-backdrop"),
				revokeObjectURL: vi.fn(),
			})
		)
	})

	const placed = (id: string, type: "text" | "signature", role: "notary" | "principal") => ({
		id,
		role,
		type,
		quicksignSignerId: role === "notary" ? "enp" : "signer-1",
		signerUserId: null,
		page: 3,
		x: 30,
		y: 300,
		width: 40,
		height: 13,
		rotation: type === "signature" ? 270 : 0,
		signed: false,
		purpose: null,
	})

	it("opens the editor with them even when the first field list was read before they existed", async () => {
		let resolveBackdrop: (value: unknown) => void = () => undefined
		getNotarialBackdrop.mockReturnValue(new Promise(resolve => (resolveBackdrop = resolve)))
		const afterPlacement = [
			...["a", "b", "c", "d"].map(id => placed(`text-${id}`, "text", "notary")),
			placed("margin-1", "signature", "principal"),
		]
		// The first read is answered before the backdrop placed anything.
		listSigningFields.mockResolvedValueOnce([]).mockResolvedValue(afterPlacement)
		render(
			<QsignFieldPlacement
				scope={quicksignScope}
				signers={[
					...signers,
					{ id: "enp", name: "Notary", email: "enp@example.com", role: "notary" },
				]}
				documentName="Deed.pdf"
				requireSignaturesToComplete
			/>
		)
		await waitFor(() => expect(listSigningFields).toHaveBeenCalledTimes(1))
		resolveBackdrop({
			scope: quicksignScope,
			pdfBase64: btoa("composed-pdf"),
			pageCount: 3,
			contentPageCount: 2,
			certificateFieldable: true,
			certificateTextFieldsRequired: 4,
			certificateFieldsPlaced: true,
		})
		const editor = await screen.findByTestId("field-placement-editor")
		expect(editor).toHaveAttribute("data-existing", "5")
		expect(listSigningFields).toHaveBeenCalledTimes(2)
		// All four blanks have their fields: no reminder to plot them.
		expect(screen.queryByText(/text fields for the ENP/)).toBeNull()
		vi.unstubAllGlobals()
	})

	it("reads the list once when the backdrop placed nothing", async () => {
		getNotarialBackdrop.mockResolvedValue({
			scope: quicksignScope,
			pdfBase64: btoa("composed-pdf"),
			pageCount: 3,
			contentPageCount: 2,
			certificateFieldable: true,
			certificateTextFieldsRequired: 4,
		})
		listSigningFields.mockResolvedValue([])
		renderPlacement()
		await screen.findByTestId("field-placement-editor")
		expect(listSigningFields).toHaveBeenCalledTimes(1)
		// The ENP removed them: the reminder says they are placed for them and asks for them back.
		expect(screen.getByText(/needs 4 text fields for the ENP/)).toBeInTheDocument()
		vi.unstubAllGlobals()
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
