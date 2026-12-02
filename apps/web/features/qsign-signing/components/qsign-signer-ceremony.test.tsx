import { ORPCError } from "@orpc/client"
import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { orpcClient } from "@/services/orpc/client"

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"
import {
	QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS,
	QSIGN_BACKDROP_TIMEOUT_MS,
} from "../lib/backdrop-failure"
import { realProxyResetError } from "../lib/proxy-reset-error.test-support"
import { QsignSignerCeremony } from "./qsign-signer-ceremony"

const completeSigning = vi.fn()
const autoFillSigningFields = vi.fn()
const acceptSigningAssent = vi.fn(async () => ({
	acceptedAt: "2026-01-01T00:00:00.000Z",
	assentVersionId: QSIGN_ASSENT_VERSION_ID,
	role: "notary",
	alreadyRecorded: false,
}))
/** Whether the fake server has the ENP's field signed, so a reload after signing shows it. */
let enpSigned = false
/** Ink the fake server holds for the principal's field once they finished; undefined while unsigned. */
let principalInk: string | undefined
const toastWarning = vi.hoisted(() => vi.fn())
const toastError = vi.hoisted(() => vi.fn())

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

vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		error: toastError,
		success: vi.fn(),
		info: vi.fn(),
		warning: toastWarning,
	}),
}))

vi.mock("@repo/signing-ui", async importOriginal => {
	const actual = await importOriginal<typeof import("@repo/signing-ui")>()
	return {
		...actual,
		PdfViewerWithOverlay: ({
			fileUrl,
			fields,
		}: {
			fileUrl: string
			fields: { id: string; interactive?: boolean; signatureValue?: string }[]
		}) => (
			<div
				data-testid="qsign-pdf-viewer"
				data-fields={fields
					.map(
						field =>
							`${field.id}:${field.interactive ? "i" : "r"}${field.signatureValue ? ":ink" : ""}`
					)
					.join(",")}
			>
				{fileUrl}
			</div>
		),
	}
})

// The signature dialog reads the saved-signature hooks (#1011), which need a QueryClient.
// Nothing is saved in this suite, so stub the three hooks and keep the pure helpers real.
vi.mock("@/features/qsign-signing/api/saved-signature.hooks", async importOriginal => ({
	...(await importOriginal<typeof import("@/features/qsign-signing/api/saved-signature.hooks")>()),
	useSavedSignaturesQuery: () => ({ data: { signature: null, initials: null } }),
	useSaveSavedSignatureMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDeleteSavedSignatureMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

vi.mock("@/services/orpc/client", () => ({
	orpc: {},
	orpcClient: {
		qsignSigning: {
			getSigningDocument: vi.fn(async () => ({ url: "https://files.example/deed.pdf" })),
			getNotarialBackdrop: vi.fn(async () => ({
				scope: { kind: "quicksign", quicksignProjectId: "project-1" },
				pdfBase64: Buffer.from("%PDF-1.4").toString("base64"),
				pageCount: 2,
				contentPageCount: 1,
			})),
			listSigningFields: vi.fn(async () => [
				{
					id: "field-enp",
					role: "notary",
					type: "signature",
					quicksignSignerId: "notary-1",
					signerUserId: null,
					label: "ENP signature",
					page: 1,
					x: 10,
					y: 10,
					width: 40,
					height: 16,
					rotation: 0,
					signed: enpSigned,
					signatureValue: enpSigned ? "Elena Reyes" : undefined,
				},
				{
					id: "field-principal",
					role: "principal",
					type: "signature",
					quicksignSignerId: "signer-1",
					signerUserId: null,
					label: "Principal signature",
					page: 1,
					x: 10,
					y: 40,
					width: 40,
					height: 16,
					rotation: 0,
					signed: Boolean(principalInk),
					signatureValue: principalInk,
				},
			]),
			autoFillSigningFields: (...args: unknown[]) => autoFillSigningFields(...args),
			acceptSigningAssent: (...args: unknown[]) => acceptSigningAssent(...args),
			declineSigning: vi.fn(),
			completeSigning: (...args: unknown[]) => completeSigning(...args),
		},
	},
}))

const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

function renderEnp(otherSignersPending: boolean, onClose?: () => void) {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
			fieldOwnerId="notary-1"
			otherSignersPending={otherSignersPending}
			onClose={onClose}
		/>
	)
}

const ACCEPTED_TEXT = `Signing terms accepted (version ${QSIGN_ASSENT_VERSION_ID})`

/** Consent was recorded earlier by the Review and accept step; the sheet only shows it. */
function ensureConsent(root: HTMLElement) {
	expect(within(root).getByText(ACCEPTED_TEXT)).toBeInTheDocument()
}

/** QUA-666 consent: the rail checkbox, replaced by a confirmation line once recorded. */
async function acceptConsent(user: ReturnType<typeof userEvent.setup>) {
	const accepted = `Signing terms accepted (version ${QSIGN_ASSENT_VERSION_ID})`
	if (screen.queryAllByText(accepted).length > 0) return
	const boxes = await screen.findAllByRole("checkbox", { name: QSIGN_ASSENT_WORDING })
	await user.click(boxes[0]!)
	await waitFor(() => expect(screen.queryAllByText(accepted).length).toBeGreaterThan(0))
}

/** The collapsed phone dock (desktop rail and phone dock both mount in jsdom). */
function mobileDock() {
	return screen.getByRole("dialog", { name: "Signing dock" })
}

async function waitForSignNextEnabled(user: ReturnType<typeof userEvent.setup>) {
	await acceptConsent(user)
	await waitFor(() => {
		expect(within(mobileDock()).getByRole("button", { name: "Next field" })).toBeEnabled()
	})
}

/** Next field scrolls to the next unsigned field; Sign this field opens its dialog. */
async function signNextField(user: ReturnType<typeof userEvent.setup>) {
	await user.click(within(mobileDock()).getByRole("button", { name: "Next field" }))
	await user.click(await within(mobileDock()).findByRole("button", { name: "Sign this field" }))
}

async function openFieldsSheet(user: ReturnType<typeof userEvent.setup>) {
	await user.click(await screen.findByRole("button", { name: "Open fields and options" }))
	return screen.getByRole("dialog", { name: "Signing tools" })
}

async function applyTypedSignature(user: ReturnType<typeof userEvent.setup>, name = "Elena Reyes") {
	await waitForSignNextEnabled(user)
	await signNextField(user)
	expect(await screen.findByRole("button", { name: "Provide signature" })).toBeDisabled()
	await user.click(screen.getByRole("tab", { name: "Type" }))
	await user.type(screen.getByLabelText("Type your signature"), name)
	expect(await screen.findByRole("button", { name: "Apply signature" })).toBeEnabled()
	await user.click(screen.getByRole("button", { name: "Apply signature" }))
	await waitFor(() =>
		expect(autoFillSigningFields).toHaveBeenCalledWith(
			expect.objectContaining({
				fieldId: "field-enp",
				signatureType: "typed",
				signatureValue: name,
			})
		)
	)
	await waitFor(() =>
		expect(screen.getByRole("button", { name: "Review & complete" })).toBeInTheDocument()
	)
}

describe("QsignSignerCeremony", () => {
	beforeEach(() => {
		acceptSigningAssent.mockClear()
		completeSigning.mockReset()
		toastWarning.mockReset()
		toastError.mockReset()
		autoFillSigningFields.mockReset()
		enpSigned = false
		principalInk = undefined
		backdropEnv.timeoutMs = undefined
		completeSigning.mockResolvedValue({ ok: true })
		autoFillSigningFields.mockImplementation(async (input: { fieldId: string }) => {
			enpSigned = true
			return { batchId: null, signedFieldIds: [input.fieldId], fields: [] }
		})
		vi.stubGlobal(
			"URL",
			Object.assign(URL, {
				createObjectURL: vi.fn(() => "blob:notarial-backdrop"),
				revokeObjectURL: vi.fn(),
			})
		)
	})

	afterEach(() => {
		cleanup()
		vi.unstubAllGlobals()
	})

	it("shows the notarial certificate backdrop during ceremony", async () => {
		renderEnp(false)
		await waitFor(() => {
			const viewers = screen.getAllByTestId("qsign-pdf-viewer")
			expect(viewers.length).toBeGreaterThan(0)
			expect(viewers[0]).toHaveTextContent("blob:notarial-backdrop")
		})
	})

	it("exposes mobile dock controls and Return to session", async () => {
		const user = userEvent.setup()
		const onClose = vi.fn()
		renderEnp(false, onClose)
		await waitForSignNextEnabled(user)
		expect(screen.getByRole("button", { name: "Open fields and options" })).toBeInTheDocument()
		// Desktop rail + mobile dock both mount (CSS media hides one in browsers; jsdom keeps both).
		expect(screen.getAllByRole("button", { name: "Return to session" }).length).toBeGreaterThan(0)

		const sheet = await openFieldsSheet(user)
		expect(within(sheet).getByRole("button", { name: "Complete signature" })).toBeDisabled()
		expect(
			within(sheet).getByText("Sign every field above to enable Complete signature.")
		).toBeInTheDocument()
	})

	it("sends the accepted assent version id and drops assentPresentationId", async () => {
		const user = userEvent.setup()
		renderEnp(false)

		// The rail asks for the terms with the same wording and version.
		const box = (await screen.findAllByRole("checkbox", { name: QSIGN_ASSENT_WORDING }))[0]!
		expect(box).toBeInTheDocument()
		expect(screen.getAllByText(`Assent version ${QSIGN_ASSENT_VERSION_ID}`).length).toBeGreaterThan(
			0
		)
		expect(screen.getAllByText("Notario.PH by Qlegal", { exact: false }).length).toBeGreaterThan(0)
		expect(screen.getAllByText("Quanby Solutions, Inc.", { exact: false }).length).toBeGreaterThan(
			0
		)

		await applyTypedSignature(user)
		// Consent is recorded through the same endpoint and payload as before.
		expect(acceptSigningAssent).toHaveBeenCalledWith(
			expect.objectContaining({ scope, assentVersionId: QSIGN_ASSENT_VERSION_ID })
		)
		expect(screen.queryByRole("button", { name: "Sign Principal signature" })).toBeNull()

		await user.click(screen.getByRole("button", { name: "Review & complete" }))
		const tools = screen.getByRole("dialog", { name: "Signing tools" })
		ensureConsent(tools)
		await user.click(within(tools).getByRole("button", { name: "Complete signature" }))
		await waitFor(() => expect(completeSigning).toHaveBeenCalled())
		const body = completeSigning.mock.calls[0]?.[0] as Record<string, unknown>
		expect(body.assentVersionId).toBe(QSIGN_ASSENT_VERSION_ID)
		expect(body).not.toHaveProperty("assentPresentationId")
		expect(body).not.toHaveProperty("p12Base64")
		expect(body).not.toHaveProperty("passphrase")
	})

	it("shows earlier signers' ink read-only in the ENP view", async () => {
		const signing = (
			orpcClient as unknown as {
				qsignSigning: { listSigningFields: ReturnType<typeof vi.fn> }
			}
		).qsignSigning
		signing.listSigningFields.mockResolvedValueOnce([
			{
				id: "field-enp",
				role: "notary",
				type: "signature",
				quicksignSignerId: "notary-1",
				signerUserId: null,
				label: "ENP signature",
				page: 1,
				x: 10,
				y: 10,
				width: 40,
				height: 16,
				rotation: 0,
				signed: false,
			},
			{
				id: "field-principal",
				role: "principal",
				type: "signature",
				quicksignSignerId: "signer-1",
				signerUserId: null,
				label: "Principal signature",
				page: 1,
				x: 10,
				y: 40,
				width: 40,
				height: 16,
				rotation: 0,
				signed: true,
				signatureValue: "data:image/png;base64,QQ==",
			},
		])
		const user = userEvent.setup()
		renderEnp(false)
		await acceptConsent(user)

		await waitFor(() => {
			const viewers = screen.getAllByTestId("qsign-pdf-viewer")
			expect(
				viewers.some(v => v.getAttribute("data-fields")?.includes("field-principal:r:ink"))
			).toBe(true)
			expect(viewers.some(v => v.getAttribute("data-fields")?.includes("field-enp:i"))).toBe(true)
		})
		expect(screen.queryByRole("button", { name: "Sign Principal signature" })).toBeNull()
	})

	it("keeps ENP fields read-only while other signers are pending", async () => {
		const user = userEvent.setup()
		const view = renderEnp(true)
		// Next field only moves around the document; nothing can be signed yet.
		expect(
			await within(mobileDock()).findByRole("button", { name: "Next field" })
		).toBeInTheDocument()
		expect(within(mobileDock()).queryByRole("button", { name: "Sign this field" })).toBeNull()
		expect(acceptSigningAssent).not.toHaveBeenCalled()

		const sheet = await openFieldsSheet(user)
		expect(within(sheet).getByRole("status")).toHaveTextContent("Waiting for signers")
		expect(
			within(sheet).getByRole("button", { name: "Sign Atty. Elena Reyes — Signature" })
		).toBeDisabled()
		expect(within(sheet).getByRole("button", { name: "Complete signature" })).toBeDisabled()

		view.rerender(
			<QsignSignerCeremony
				scope={scope}
				signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
				fieldOwnerId="notary-1"
				otherSignersPending={false}
			/>
		)
		await waitFor(() => {
			expect(screen.queryByRole("status")).toBeNull()
		})
		// Signing opened: accept the terms, then the field can be signed.
		await acceptConsent(user)
		expect(
			within(sheet).getByRole("button", { name: "Sign Atty. Elena Reyes — Signature" })
		).toBeEnabled()
	})

	it("before the terms are accepted, the dock offers Accept terms and the sheet's Sign stays off", async () => {
		const user = userEvent.setup()
		renderEnp(false)

		const accept = await within(mobileDock()).findByRole("button", { name: "Accept terms" })
		expect(within(mobileDock()).queryByRole("button", { name: "Sign this field" })).toBeNull()
		await user.click(accept)
		const sheet = screen.getByRole("dialog", { name: "Signing tools" })
		const sign = within(sheet).getByRole("button", { name: "Sign Atty. Elena Reyes — Signature" })
		expect(sign).toBeDisabled()
		expect(acceptSigningAssent).not.toHaveBeenCalled()
		expect(autoFillSigningFields).not.toHaveBeenCalled()

		await user.click(within(sheet).getByRole("checkbox", { name: QSIGN_ASSENT_WORDING }))
		await waitFor(() => expect(acceptSigningAssent).toHaveBeenCalled())
		await waitFor(() => expect(sign).toBeEnabled())
		await user.click(sign)
		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
	})

	it("completes without a certificate upload and retries step-up with the same assent id", async () => {
		const user = userEvent.setup()
		const storage = vi.spyOn(Storage.prototype, "setItem")
		completeSigning
			.mockRejectedValueOnce({
				data: { code: "STEP_UP_REQUIRED", stepUp: true },
				message: "step-up required",
			})
			.mockResolvedValueOnce({ ok: true })
		renderEnp(false)

		await applyTypedSignature(user)
		expect(screen.queryByLabelText("Certificate file (.p12)")).toBeNull()
		expect(screen.queryByLabelText("Certificate passphrase")).toBeNull()

		await user.click(screen.getByRole("button", { name: "Review & complete" }))
		const tools = screen.getByRole("dialog", { name: "Signing tools" })
		ensureConsent(tools)
		await user.click(within(tools).getByRole("button", { name: "Complete signature" }))

		expect(await screen.findByRole("dialog", { name: "Email code" })).toBeInTheDocument()
		await user.type(screen.getByRole("textbox", { name: "Email code" }), "123456")
		await user.click(screen.getByRole("button", { name: "Submit code" }))

		await waitFor(() => expect(completeSigning).toHaveBeenCalledTimes(2))
		const first = completeSigning.mock.calls[0]?.[0] as Record<string, unknown>
		const second = completeSigning.mock.calls[1]?.[0] as Record<string, unknown>
		expect(first.assentVersionId).toBe(QSIGN_ASSENT_VERSION_ID)
		expect(first).not.toHaveProperty("p12Base64")
		expect(first).not.toHaveProperty("passphrase")
		expect(second).toMatchObject({
			mfaCode: "123456",
			assentVersionId: QSIGN_ASSENT_VERSION_ID,
		})
		expect(second).not.toHaveProperty("p12Base64")
		expect(second).not.toHaveProperty("passphrase")
		expect(first).not.toHaveProperty("assentPresentationId")
		expect(second).not.toHaveProperty("assentPresentationId")
		expect(storage).not.toHaveBeenCalled()
		storage.mockRestore()
	})

	describe("seal-card skips are surfaced to the ENP (QUA-630)", () => {
		const cardSkip = {
			pageNumber: 2,
			part: "footer" as const,
			code: "PAGE_TOO_SMALL" as const,
			reason: "page cannot hold the notarial frame",
			message: "Page 2: The seal card was left off because the page is too small to hold it.",
		}

		function backdropWith(frameSkips: unknown[]) {
			const signing = (
				orpcClient as unknown as {
					qsignSigning: { getNotarialBackdrop: ReturnType<typeof vi.fn> }
				}
			).qsignSigning
			signing.getNotarialBackdrop.mockResolvedValueOnce({
				scope: { kind: "quicksign", quicksignProjectId: "project-1" },
				pdfBase64: Buffer.from("%PDF-1.4").toString("base64"),
				pageCount: 3,
				contentPageCount: 2,
				frameSkips,
			})
		}

		it("AC1: the preview tells the ENP which page loses what, and why", async () => {
			backdropWith([cardSkip])
			renderEnp(false)
			const notice = await screen.findByTestId("qsign-frame-skip-notice")
			expect(notice).toHaveTextContent(cardSkip.message)
		})

		it("AC1: a clean preview shows no notice", async () => {
			backdropWith([])
			renderEnp(false)
			await waitForSignNextEnabled(userEvent.setup())
			expect(screen.queryByTestId("qsign-frame-skip-notice")).toBeNull()
		})

		it("does not show the notice to a principal, who is not the one sealing", async () => {
			backdropWith([cardSkip])
			render(
				<QsignSignerCeremony
					scope={scope}
					signer={{ id: "signer-1", name: "Elena Cruz", role: "principal" }}
					fieldOwnerId="signer-1"
				/>
			)
			await waitFor(() =>
				expect(screen.getAllByTestId("qsign-pdf-viewer").length).toBeGreaterThan(0)
			)
			expect(screen.queryByTestId("qsign-frame-skip-notice")).toBeNull()
		})

		it("AC2: Complete tells the ENP what the sealed package went out without", async () => {
			const user = userEvent.setup()
			completeSigning.mockResolvedValueOnce({
				signedAt: "2026-11-14T08:00:00.000Z",
				role: "notary",
				assentVersionId: QSIGN_ASSENT_VERSION_ID,
				frameSkips: [cardSkip],
			})
			renderEnp(false)
			await applyTypedSignature(user)
			await user.click(screen.getByRole("button", { name: "Review & complete" }))
			const tools = screen.getByRole("dialog", { name: "Signing tools" })
			ensureConsent(tools)
			await user.click(within(tools).getByRole("button", { name: "Complete signature" }))

			await waitFor(() =>
				expect(toastWarning).toHaveBeenCalledWith(
					"Sealed, but some pages are missing part of the notarial frame.",
					expect.objectContaining({ description: cardSkip.message })
				)
			)
		})

		it("AC3: a Complete with nothing skipped raises no warning", async () => {
			const user = userEvent.setup()
			completeSigning.mockResolvedValueOnce({
				signedAt: "2026-11-14T08:00:00.000Z",
				role: "notary",
				assentVersionId: QSIGN_ASSENT_VERSION_ID,
				frameSkips: [],
			})
			renderEnp(false)
			await applyTypedSignature(user)
			await user.click(screen.getByRole("button", { name: "Review & complete" }))
			const tools = screen.getByRole("dialog", { name: "Signing tools" })
			ensureConsent(tools)
			await user.click(within(tools).getByRole("button", { name: "Complete signature" }))
			await waitFor(() => expect(completeSigning).toHaveBeenCalled())
			expect(toastWarning).not.toHaveBeenCalled()
		})
	})

	it("shows the friendly message when Complete is refused for a PDF it cannot process (QUA-629)", async () => {
		const user = userEvent.setup()
		const friendly = "This file has an unusual structure. Export it as a new PDF and re-upload it."
		// What the oRPC client throws for the backend's 400: the message, the status and data.code.
		completeSigning.mockRejectedValueOnce(
			Object.assign(new Error(friendly), {
				code: "BAD_REQUEST",
				status: 400,
				data: { code: "PDF_UNUSUAL_STRUCTURE" },
			})
		)
		renderEnp(false)

		await applyTypedSignature(user)
		await user.click(screen.getByRole("button", { name: "Review & complete" }))
		const tools = screen.getByRole("dialog", { name: "Signing tools" })
		ensureConsent(tools)
		await user.click(within(tools).getByRole("button", { name: "Complete signature" }))

		await waitFor(() => expect(toastError).toHaveBeenCalledWith(friendly))
		expect(toastError).not.toHaveBeenCalledWith("Could not complete signing.")
		expect(toastError).not.toHaveBeenCalledWith(expect.stringMatching(/Failed to locate/i))
	})

	describe("when Complete cannot seal this file (QUA-631)", () => {
		async function completeEnp(user: ReturnType<typeof userEvent.setup>) {
			await applyTypedSignature(user)
			await user.click(screen.getByRole("button", { name: "Review & complete" }))
			const tools = screen.getByRole("dialog", { name: "Signing tools" })
			ensureConsent(tools)
			await user.click(within(tools).getByRole("button", { name: "Complete signature" }))
		}
		const refusal = () =>
			Object.assign(
				new Error(
					"This file has more than 500 pages, which is the limit for signing. Split it into smaller files and re-upload."
				),
				{
					code: "BAD_REQUEST",
					status: 400,
					data: { code: "PDF_TOO_MANY_PAGES", fileName: "Deed of Sale.pdf" },
				}
			)

		it("AC5: says which file failed, why, and that the other documents are not affected", async () => {
			const user = userEvent.setup()
			completeSigning.mockRejectedValueOnce(refusal())
			renderEnp(false)
			await completeEnp(user)

			const notice = await screen.findByTestId("qsign-seal-failure-notice")
			expect(notice).toHaveAttribute("data-code", "PDF_TOO_MANY_PAGES")
			expect(notice).toHaveTextContent("“Deed of Sale.pdf” could not be sealed.")
			expect(notice).toHaveTextContent("more than 500 pages")
			expect(notice).toHaveTextContent("Code: PDF_TOO_MANY_PAGES")
			expect(notice).toHaveTextContent("Your other documents in this session are not affected.")
			expect(toastError).toHaveBeenCalledWith(
				expect.stringMatching(/^Deed of Sale\.pdf: .*500 pages/)
			)
		})

		it("keeps the signing controls usable, so Complete can be tried again, and clears the notice", async () => {
			const user = userEvent.setup()
			completeSigning.mockRejectedValueOnce(refusal())
			renderEnp(false)
			await completeEnp(user)
			await screen.findByTestId("qsign-seal-failure-notice")

			const tools = screen.getByRole("dialog", { name: "Signing tools" })
			const again = within(tools).getByRole("button", { name: "Complete signature" })
			await waitFor(() => expect(again).toBeEnabled())
			await user.click(again)
			await waitFor(() => expect(completeSigning).toHaveBeenCalledTimes(2))
			await waitFor(() => expect(screen.queryByTestId("qsign-seal-failure-notice")).toBeNull())
		})

		it("names no file when the server named none, and shows the toast text unchanged", async () => {
			const user = userEvent.setup()
			const friendly = "This PDF is password-protected or encrypted."
			completeSigning.mockRejectedValueOnce(
				Object.assign(new Error(friendly), { code: "BAD_REQUEST", status: 400 })
			)
			renderEnp(false)
			await completeEnp(user)

			const notice = await screen.findByTestId("qsign-seal-failure-notice")
			expect(notice).toHaveTextContent("This document could not be sealed.")
			expect(notice).toHaveTextContent(friendly)
			expect(toastError).toHaveBeenCalledWith(friendly)
		})

		it("a busy session says 'try again' and does not claim the document failed", async () => {
			const user = userEvent.setup()
			completeSigning.mockRejectedValueOnce(
				Object.assign(
					new Error("Someone else is finishing a step on this document. Try again in a moment."),
					{
						code: "CONFLICT",
						status: 409,
						data: { code: "SIGNING_BUSY" },
					}
				)
			)
			renderEnp(false)
			await completeEnp(user)

			const notice = await screen.findByTestId("qsign-seal-failure-notice")
			expect(notice).toHaveTextContent("Not sealed yet.")
			expect(notice).toHaveTextContent("Try again in a moment.")
			expect(notice).not.toHaveTextContent("could not be sealed")
			expect(notice).toHaveTextContent(
				"Someone else is finishing a step on this document. Try again in a moment."
			)
			// Nothing for the person to quote: no internal code on screen.
			expect(notice).not.toHaveTextContent("SIGNING_BUSY")
			expect(notice).not.toHaveTextContent("Code:")
		})

		it("a seal that took too long says 'try again', names the file and shows no code", async () => {
			const user = userEvent.setup()
			completeSigning.mockRejectedValueOnce(
				Object.assign(
					new Error(
						"Sealing this document took too long, so nothing was changed. Try again in a moment. If it keeps happening, export it as a new, smaller PDF."
					),
					{
						code: "UNPROCESSABLE_CONTENT",
						status: 422,
						data: { code: "SEAL_TIMEOUT", fileName: "Deed of Sale.pdf" },
					}
				)
			)
			renderEnp(false)
			await completeEnp(user)

			const notice = await screen.findByTestId("qsign-seal-failure-notice")
			expect(notice).toHaveTextContent("“Deed of Sale.pdf” could not be sealed.")
			expect(notice).toHaveTextContent("Try again in a moment.")
			expect(notice).not.toHaveTextContent("SEAL_TIMEOUT")
			expect(notice).not.toHaveTextContent("Code:")
		})

		it("a failed seal offers Try again and keeps the incident id", async () => {
			const user = userEvent.setup()
			completeSigning.mockRejectedValueOnce(
				Object.assign(new Error("Notario.PH by Qlegal could not seal this document."), {
					code: "INTERNAL_SERVER_ERROR",
					status: 500,
					data: {
						code: "SEAL_FAILED",
						fileName: "Deed of Sale.pdf",
						incidentId: "8c1d0b2e-6a4f-4c2a-9d11-0a0b0c0d0e0f",
					},
				})
			)
			renderEnp(false)
			await completeEnp(user)

			const notice = await screen.findByTestId("qsign-seal-failure-notice")
			expect(notice).toHaveTextContent("“Deed of Sale.pdf” could not be sealed.")
			expect(notice).toHaveTextContent("Nothing was changed. You can try again.")
			expect(notice).toHaveTextContent("Reference 8c1d0b2e-6a4f-4c2a-9d11-0a0b0c0d0e0f")
			expect(notice).not.toHaveTextContent("Code:")
			await user.click(within(notice).getByRole("button", { name: "Try again" }))
			await waitFor(() => expect(completeSigning).toHaveBeenCalledTimes(2))
		})

		it("shows no notice when Complete succeeds", async () => {
			const user = userEvent.setup()
			renderEnp(false)
			await completeEnp(user)
			await waitFor(() => expect(completeSigning).toHaveBeenCalledTimes(1))
			expect(screen.queryByTestId("qsign-seal-failure-notice")).toBeNull()
		})
	})

	describe("when the notarial backdrop cannot be prepared", () => {
		const backdrop = () => vi.mocked(orpcClient.qsignSigning.getNotarialBackdrop)

		it("shows the notice with its code, keeps the original PDF and keeps signing usable", async () => {
			const user = userEvent.setup()
			backdrop().mockRejectedValueOnce(
				Object.assign(new Error("The notary signature field does not match any layout."), {
					code: "CONFLICT",
					status: 409,
					data: { code: "BACKDROP_LAYOUT_PIN_REFUSED" },
				})
			)
			const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
			renderEnp(false)

			const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
			expect(notice).toHaveAttribute("data-code", "BACKDROP_LAYOUT_PIN_REFUSED")
			expect(notice).toHaveTextContent(
				"Preview unavailable: the notarial frame and certificate page could not be prepared (code BACKDROP_LAYOUT_PIN_REFUSED)."
			)
			// The raw PDF stays visible, and the notice does not block the signing controls.
			await waitFor(() =>
				expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveTextContent(
					"https://files.example/deed.pdf"
				)
			)
			expect(screen.queryByText("blob:notarial-backdrop")).toBeNull()
			expect(toastError).not.toHaveBeenCalled()
			await applyTypedSignature(user)
			expect(warn).toHaveBeenCalledWith(expect.stringContaining("BACKDROP_LAYOUT_PIN_REFUSED"))
			warn.mockRestore()
		})

		it("maps the proxy's bare 500 after an upstream reset (the real oRPC error) to BACKDROP_TIMEOUT and keeps signing usable", async () => {
			backdrop().mockRejectedValueOnce(await realProxyResetError())
			const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
			renderEnp(false)

			const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
			expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
			expect(notice).toHaveTextContent("Preview took too long")
			await waitForSignNextEnabled(userEvent.setup())
			warn.mockRestore()
		})

		it("maps a plain error to BACKDROP_UNAVAILABLE", async () => {
			backdrop().mockRejectedValueOnce(new Error("Internal server error"))
			const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
			renderEnp(false)

			const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
			expect(notice).toHaveAttribute("data-code", "BACKDROP_UNAVAILABLE")
			await waitForSignNextEnabled(userEvent.setup())
			warn.mockRestore()
		})

		it.each([
			["PDF_ENCRYPTED", "password-protected, so it can't be shown or signed here"],
			["PDF_UNREADABLE", "could not be read as a PDF"],
			["PDF_NO_PAGES", "has no pages"],
			["BACKDROP_ORIGINAL_UNAVAILABLE", "could not be opened from storage"],
		])(
			"%s never loads the original in the viewer and makes signing clearly unavailable",
			async (code, text) => {
				backdrop().mockRejectedValueOnce(
					Object.assign(new Error("server text"), {
						code: "BAD_REQUEST",
						status: 400,
						data: { code },
					})
				)
				const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
				const onClose = vi.fn()
				const user = userEvent.setup()
				renderEnp(false, onClose)

				const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
				expect(notice).toHaveAttribute("data-code", code)
				expect(notice).toHaveAttribute("role", "alert")
				expect(notice).toHaveTextContent(text)
				expect(notice).not.toHaveTextContent("original pages are shown below")
				const panel = screen.getByTestId("qsign-document-unavailable")
				expect(panel).toHaveTextContent("Signing is unavailable for this document")
				// No viewer, so no password prompt loop; and no way to sign or complete.
				expect(screen.queryByTestId("qsign-pdf-viewer")).toBeNull()
				expect(screen.queryByRole("button", { name: "Next field" })).toBeNull()
				expect(screen.queryByRole("button", { name: "Open fields and options" })).toBeNull()
				await user.click(within(panel).getByRole("button", { name: "Close" }))
				expect(onClose).toHaveBeenCalledTimes(1)
				warn.mockRestore()
			}
		)

		it("PDF_UNUSUAL_STRUCTURE still falls back to the original pages, which pdf.js opens", async () => {
			backdrop().mockRejectedValueOnce(
				Object.assign(new Error("server text"), {
					code: "BAD_REQUEST",
					status: 400,
					data: { code: "PDF_UNUSUAL_STRUCTURE" },
				})
			)
			const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
			renderEnp(false)
			await screen.findByTestId("qsign-backdrop-failure-notice")
			await waitFor(() =>
				expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveTextContent(
					"https://files.example/deed.pdf"
				)
			)
			expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()
			warn.mockRestore()
		})

		it("a plain-text 500 from the proxy shows BACKDROP_TIMEOUT, not BACKDROP_UNAVAILABLE, with the original PDF", async () => {
			backdrop().mockRejectedValueOnce(plainTextProxy500())
			const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
			renderEnp(false)

			const notice = await screen.findByTestId("qsign-backdrop-failure-notice")
			expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
			expect(notice).toHaveAttribute("role", "alert")
			expect(notice).toHaveTextContent("Preview took too long")
			expect(notice).toHaveTextContent("Try again")
			expect(notice).not.toHaveTextContent("BACKDROP_UNAVAILABLE")
			await waitFor(() =>
				expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveTextContent(
					"https://files.example/deed.pdf"
				)
			)
			expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()
			warn.mockRestore()
		})

		describe("a backdrop request that never answers", () => {
			afterEach(() => vi.useRealTimers())

			const hangOnce = () => {
				const seen: { signal?: AbortSignal } = {}
				backdrop().mockImplementationOnce(((
					_scope: unknown,
					options?: { signal?: AbortSignal }
				) => {
					seen.signal = options?.signal
					return new Promise(() => undefined)
				}) as never)
				return seen
			}

			it("gives up at 25 s by default, well under the ~30 s proxy limit", async () => {
				vi.useFakeTimers()
				const seen = hangOnce()
				const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
				renderEnp(false)

				await vi.advanceTimersByTimeAsync(24_999)
				expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
				expect(seen.signal?.aborted).toBe(false)

				await vi.advanceTimersByTimeAsync(1)
				const notice = await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
				expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
				expect(seen.signal?.aborted).toBe(true)
				expect(QSIGN_BACKDROP_DEFAULT_TIMEOUT_MS).toBe(25_000)
				warn.mockRestore()
			})

			it("honours NEXT_PUBLIC_QSIGN_BACKDROP_TIMEOUT_MS", async () => {
				vi.useFakeTimers()
				backdropEnv.timeoutMs = "8000"
				hangOnce()
				const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
				renderEnp(false)

				await vi.advanceTimersByTimeAsync(7_999)
				expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
				await vi.advanceTimersByTimeAsync(1)
				const notice = await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
				expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
				warn.mockRestore()
			})

			it("is aborted after the cap, shows BACKDROP_TIMEOUT and falls back to the original PDF", async () => {
				vi.useFakeTimers()
				let signal: AbortSignal | undefined
				backdrop().mockImplementationOnce(((
					_scope: unknown,
					options?: { signal?: AbortSignal }
				) => {
					signal = options?.signal
					return new Promise(() => undefined)
				}) as never)
				const warn = vi.spyOn(console, "warn").mockImplementation(() => undefined)
				renderEnp(false)

				await vi.advanceTimersByTimeAsync(QSIGN_BACKDROP_TIMEOUT_MS - 1)
				expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
				expect(signal?.aborted).toBe(false)

				await vi.advanceTimersByTimeAsync(1)
				const notice = await vi.waitFor(() => screen.getByTestId("qsign-backdrop-failure-notice"))
				expect(notice).toHaveAttribute("data-code", "BACKDROP_TIMEOUT")
				expect(notice).toHaveAttribute("role", "alert")
				expect(signal?.aborted).toBe(true)
				await vi.waitFor(() =>
					expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveTextContent(
						"https://files.example/deed.pdf"
					)
				)
				expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()
				warn.mockRestore()
			})
		})

		it("shows no notice when the backdrop loads", async () => {
			renderEnp(false)

			await waitFor(() =>
				expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveTextContent(
					"blob:notarial-backdrop"
				)
			)
			expect(screen.queryByTestId("qsign-backdrop-failure-notice")).toBeNull()
		})
	})

	describe("signed-document preview", () => {
		const PREVIEW_BUTTON = "Preview signed document"

		function previewDialog() {
			return screen.getByTestId("qsign-document-preview")
		}

		it("offers no preview until a field is signed", async () => {
			const user = userEvent.setup()
			renderEnp(false)
			await acceptConsent(user)

			expect(screen.queryByRole("button", { name: PREVIEW_BUTTON })).toBeNull()
			expect(screen.queryByTestId("qsign-document-preview")).toBeNull()
		})

		it("the ENP's preview shows the principal's completed signature and the ENP's own applied one", async () => {
			principalInk = "data:image/png;base64,QQ=="
			const user = userEvent.setup()
			renderEnp(false)
			await applyTypedSignature(user)

			await user.click(screen.getAllByRole("button", { name: PREVIEW_BUTTON })[0]!)

			const viewer = within(previewDialog()).getByTestId("qsign-pdf-viewer")
			// The same composed document the ceremony shows, with both marks drawn read-only.
			expect(viewer).toHaveTextContent("blob:notarial-backdrop")
			const fields = viewer.getAttribute("data-fields") ?? ""
			expect(fields).toContain("field-principal:r:ink")
			expect(fields).toContain("field-enp:r:ink")
			// The mock writes ":i" for interactive and ":ink" for a signature value, so a bare
			// ":i" check would also match ink. Every field in the preview must be read-only.
			expect(fields.split(",").every(field => field.includes(":r"))).toBe(true)
		})

		it("a principal's preview shows their own ink and leaves the ENP's field as a placeholder", async () => {
			const signing = (
				orpcClient as unknown as {
					qsignSigning: { listSigningFields: ReturnType<typeof vi.fn> }
				}
			).qsignSigning
			signing.listSigningFields.mockResolvedValueOnce([
				{
					id: "field-enp",
					role: "notary",
					type: "signature",
					quicksignSignerId: "notary-1",
					signerUserId: null,
					label: "ENP signature",
					page: 1,
					x: 10,
					y: 10,
					width: 40,
					height: 16,
					rotation: 0,
					signed: false,
				},
				{
					id: "field-principal",
					role: "principal",
					type: "signature",
					quicksignSignerId: "signer-1",
					signerUserId: null,
					label: "Principal signature",
					page: 1,
					x: 10,
					y: 40,
					width: 40,
					height: 16,
					rotation: 0,
					signed: true,
					signatureValue: "data:image/png;base64,QQ==",
				},
			])
			const user = userEvent.setup()
			render(
				<QsignSignerCeremony
					scope={scope}
					signer={{ id: "principal-user", name: "Juan Dela Cruz", role: "principal" }}
					fieldOwnerId="signer-1"
				/>
			)
			const open = (await screen.findAllByRole("button", { name: PREVIEW_BUTTON }))[0]!
			await user.click(open)

			const fields =
				within(previewDialog()).getByTestId("qsign-pdf-viewer").getAttribute("data-fields") ?? ""
			expect(fields).toContain("field-principal:r:ink")
			expect(fields).toContain("field-enp:r")
			expect(fields).not.toContain("field-enp:r:ink")
		})

		it("never gates Complete signature: signing finishes without opening the preview", async () => {
			const user = userEvent.setup()
			renderEnp(false)
			await applyTypedSignature(user)

			// The button is there, and untouched.
			expect(screen.getAllByRole("button", { name: PREVIEW_BUTTON }).length).toBeGreaterThan(0)
			await user.click(screen.getByRole("button", { name: "Review & complete" }))
			const tools = screen.getByRole("dialog", { name: "Signing tools" })
			expect(within(tools).getByRole("button", { name: "Complete signature" })).toBeEnabled()
			await user.click(within(tools).getByRole("button", { name: "Complete signature" }))

			await waitFor(() => expect(completeSigning).toHaveBeenCalledTimes(1))
			expect(screen.queryByTestId("qsign-document-preview")).toBeNull()
		})

		it("opening and closing the preview changes nothing about Complete signature", async () => {
			const user = userEvent.setup()
			renderEnp(false)
			await applyTypedSignature(user)

			await user.click(screen.getAllByRole("button", { name: PREVIEW_BUTTON })[0]!)
			await user.click(within(previewDialog()).getByRole("button", { name: "Close preview" }))
			await waitFor(() => expect(screen.queryByTestId("qsign-document-preview")).toBeNull())

			expect(autoFillSigningFields).toHaveBeenCalledTimes(1)
			expect(completeSigning).not.toHaveBeenCalled()
			await user.click(screen.getByRole("button", { name: "Review & complete" }))
			const tools = screen.getByRole("dialog", { name: "Signing tools" })
			expect(within(tools).getByRole("button", { name: "Complete signature" })).toBeEnabled()
		})
	})
})
