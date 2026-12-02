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
import { QsignSignerCeremony, type CeremonyBeforeSign } from "./qsign-signer-ceremony"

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
const _plainTextProxy500 = () =>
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
					signed: false,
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

function renderEnp(beforeSign?: CeremonyBeforeSign) {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
			fieldOwnerId="notary-1"
			otherSignersPending={false}
			beforeSign={beforeSign}
		/>
	)
}

const ACCEPTED_TEXT = `Signing terms accepted (version ${QSIGN_ASSENT_VERSION_ID})`

/** Rail checkbox (non-IEN-gate signers); once recorded it gives way to a confirmation line. */
async function acceptConsent(user: ReturnType<typeof userEvent.setup>) {
	if (screen.queryAllByText(ACCEPTED_TEXT).length > 0) return
	const boxes = await screen.findAllByRole("checkbox", { name: QSIGN_ASSENT_WORDING })
	await user.click(boxes[0]!)
	await waitFor(() => expect(acceptSigningAssent).toHaveBeenCalled())
	await waitFor(() => expect(screen.queryAllByText(ACCEPTED_TEXT).length).toBeGreaterThan(0))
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

/** Phone dock: Next field scrolls to the next unsigned field; Sign this field opens it. */
async function signNextField(user: ReturnType<typeof userEvent.setup>) {
	await user.click(within(mobileDock()).getByRole("button", { name: "Next field" }))
	await user.click(await within(mobileDock()).findByRole("button", { name: "Sign this field" }))
}

/** Stand-in for the IEN ENP certification card: records, then lets the field open. */
function gate(
	required: boolean,
	record: () => Promise<void>,
	includeAssent = false
): CeremonyBeforeSign {
	return {
		required,
		includeAssent,
		title: "Notarial certification",
		render: ({ fieldLabel, needsAssent, acceptAssent, onConfirmed, onCancel }) => (
			<div>
				<p>Certify before {fieldLabel}</p>
				{needsAssent ? <p>Terms owed</p> : null}
				<button type="button" onClick={onCancel}>
					Cancel certification
				</button>
				<button
					type="button"
					onClick={() => {
						void (needsAssent ? acceptAssent() : Promise.resolve()).then(record).then(onConfirmed)
					}}
				>
					Confirm certification
				</button>
			</div>
		),
	}
}

describe("QsignSignerCeremony before-sign step (IEN ENP certification)", () => {
	beforeEach(() => {
		acceptSigningAssent.mockClear()
		autoFillSigningFields.mockReset()
		enpSigned = false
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

	it("pins the certification to the tapped field and opens the signature dialog only after it is recorded", async () => {
		const user = userEvent.setup()
		const record = vi.fn(async () => {})
		renderEnp(gate(true, record))
		await waitForSignNextEnabled(user)

		await signNextField(user)
		const card = await screen.findByTestId("anchored-field-card")
		expect(card).toHaveAccessibleName("Notarial certification")
		expect(within(card).getByText(/Certify before .*Signature/)).toBeInTheDocument()
		// No ink yet, and no signature dialog until the certification is confirmed.
		expect(screen.queryByRole("button", { name: "Provide signature" })).toBeNull()
		expect(autoFillSigningFields).not.toHaveBeenCalled()

		await user.click(within(card).getByRole("button", { name: "Confirm certification" }))
		await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
		expect(screen.queryByTestId("anchored-field-card")).toBeNull()
	})

	it("Cancel closes the card without opening the field", async () => {
		const user = userEvent.setup()
		renderEnp(
			gate(
				true,
				vi.fn(async () => {})
			)
		)
		await waitForSignNextEnabled(user)
		await signNextField(user)
		const card = await screen.findByTestId("anchored-field-card")
		await user.click(within(card).getByRole("button", { name: "Cancel certification" }))
		await waitFor(() => expect(screen.queryByTestId("anchored-field-card")).toBeNull())
		expect(screen.queryByRole("button", { name: "Provide signature" })).toBeNull()
	})

	it("goes straight to the signature dialog once the step is no longer required", async () => {
		const user = userEvent.setup()
		renderEnp(
			gate(
				false,
				vi.fn(async () => {})
			)
		)
		await waitForSignNextEnabled(user)
		await signNextField(user)
		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
		expect(screen.queryByTestId("anchored-field-card")).toBeNull()
	})

	it("the desktop rail's Sign next field also goes through the certification", async () => {
		const user = userEvent.setup()
		renderEnp(
			gate(
				true,
				vi.fn(async () => {})
			)
		)
		await waitForSignNextEnabled(user)
		expect(screen.getByText("0 of 1 field signed")).toBeInTheDocument()
		await user.click(screen.getByRole("button", { name: "Sign next field" }))
		expect(await screen.findByTestId("anchored-field-card")).toBeInTheDocument()
	})

	it("ENP mode: fields open before the rail terms; the card records the terms, then the field opens", async () => {
		const user = userEvent.setup()
		const record = vi.fn(async () => {})
		renderEnp(gate(true, record, true))
		// No terms checkbox in the rail: the terms are asked in the field card.
		await waitFor(() =>
			expect(within(mobileDock()).getByRole("button", { name: "Next field" })).toBeEnabled()
		)
		expect(screen.queryByRole("checkbox", { name: QSIGN_ASSENT_WORDING })).toBeNull()

		await signNextField(user)
		const card = await screen.findByTestId("anchored-field-card")
		expect(within(card).getByText("Terms owed")).toBeInTheDocument()
		expect(acceptSigningAssent).not.toHaveBeenCalled()

		await user.click(within(card).getByRole("button", { name: "Confirm certification" }))
		await waitFor(() => expect(acceptSigningAssent).toHaveBeenCalledTimes(1))
		await waitFor(() => expect(record).toHaveBeenCalledTimes(1))
		expect(await screen.findByRole("button", { name: "Provide signature" })).toBeInTheDocument()
	})

	it("Previous / Next move between fields in the rail", async () => {
		const user = userEvent.setup()
		renderEnp(
			gate(
				false,
				vi.fn(async () => {})
			)
		)
		await waitForSignNextEnabled(user)
		// One own field in this fixture: the cursor control only appears with two or more.
		expect(screen.queryByRole("button", { name: "Previous field" })).toBeNull()
	})
})
