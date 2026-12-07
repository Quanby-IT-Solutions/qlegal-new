import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"
import { QsignSignerCeremony } from "./qsign-signer-ceremony"

const rotateSigningField = vi.fn()
const acceptSigningAssent = vi.fn(async () => ({
	acceptedAt: "2026-01-01T00:00:00.000Z",
	assentVersionId: QSIGN_ASSENT_VERSION_ID,
	role: "principal",
	alreadyRecorded: false,
}))
let rows: Array<Record<string, unknown>> = []

vi.mock("@repo/signing-ui", async importOriginal => {
	const actual = await importOriginal<typeof import("@repo/signing-ui")>()
	return {
		...actual,
		PdfViewerWithOverlay: ({
			fields,
			onFieldRotate,
		}: {
			fields: { id: string; rotation?: number; rotatable?: boolean; signed?: boolean }[]
			onFieldRotate?: (fieldId: string) => void
		}) => (
			<div
				data-testid="qsign-pdf-viewer"
				data-rotate-wired={onFieldRotate ? "yes" : "no"}
				data-fields={fields
					.map(
						f =>
							`${f.id}:${f.rotation ?? 0}${f.rotatable ? ":rotatable" : ""}${f.signed ? ":signed" : ""}`
					)
					.join(",")}
			/>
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
			getNotarialBackdrop: vi.fn(async () => null),
			listSigningFields: vi.fn(async () => rows),
			autoFillSigningFields: vi.fn(),
			clearSigningField: vi.fn(),
			rotateSigningField: (...args: unknown[]) => rotateSigningField(...args),
			acceptSigningAssent: (...args: unknown[]) => acceptSigningAssent(...args),
			declineSigning: vi.fn(),
			completeSigning: vi.fn(),
		},
	},
}))

const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

function field(id: string, label: string, overrides: Record<string, unknown> = {}) {
	return {
		id,
		role: "principal",
		type: "signature",
		quicksignSignerId: "signer-1",
		signerUserId: null,
		label,
		page: 1,
		x: 10,
		y: 10,
		width: 40,
		height: 16,
		rotation: 0,
		signed: false,
		...overrides,
	}
}

function renderPrincipal(notYourTurn = false) {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "u-1", name: "Maria Santos", role: "principal" }}
			fieldOwnerId="signer-1"
			notYourTurn={notYourTurn}
			waitingForText={notYourTurn ? "Waiting for Juan to sign." : undefined}
		/>
	)
}

function viewerFields() {
	return screen.getAllByTestId("qsign-pdf-viewer")[0]?.getAttribute("data-fields")
}

/**
 * Record QUA-666 consent through the rail checkbox first — these tests are about rotation, and
 * consent has its own coverage in the ceremony spec.
 */
async function acceptConsent(user: ReturnType<typeof userEvent.setup>) {
	const accepted = `Signing terms accepted (version ${QSIGN_ASSENT_VERSION_ID})`
	if (screen.queryAllByText(accepted).length > 0) return
	const boxes = await screen.findAllByRole("checkbox", { name: QSIGN_ASSENT_WORDING })
	await user.click(boxes[0]!)
	await waitFor(() => expect(screen.queryAllByText(accepted).length).toBeGreaterThan(0))
}

function notaryRows() {
	return [
		field("n-1", "Signature 1", {
			role: "notary",
			quicksignSignerId: "notary-1",
			signed: true,
			signatureValue: "data:image/png;base64,QQ==",
		}),
	]
}

function renderNotary() {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
			fieldOwnerId="notary-1"
		/>
	)
}

const ENP_ROTATE = /^Rotate .*Signature 90 degrees clockwise$/

// BC-14: a client must not be able to alter the orientation of a plotted signature.
// Rotation is the ENP's control only (AD4 is narrowed to the notary's own marks).
describe("Rotation of plotted signatures is locked for clients (BC-14)", () => {
	beforeEach(() => {
		rotateSigningField.mockReset()
		rotateSigningField.mockImplementation(async (input: { fieldId: string; rotation: number }) => ({
			...field(input.fieldId, "x"),
			rotation: input.rotation,
		}))
		rows = [
			field("p-1", "Signature 1", {
				signed: true,
				signatureValue: "data:image/png;base64,QQ==",
			}),
			field("p-2", "Date 2", { type: "date" }),
		]
	})
	afterEach(() => cleanup())

	it("never offers a client rotate, on the document or in the list", async () => {
		const user = userEvent.setup()
		renderPrincipal()
		await waitFor(() => expect(viewerFields()).toBe("p-1:0:signed,p-2:0"))
		expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveAttribute("data-rotate-wired", "no")
		await acceptConsent(user)
		expect(screen.queryByRole("button", { name: /^Rotate / })).toBeNull()
		expect(rotateSigningField).not.toHaveBeenCalled()
	})

	it("shows a client's signature in its stored orientation without any way to change it", async () => {
		rows = [field("p-1", "Signature 1", { rotation: 90 })]
		renderPrincipal()
		await waitFor(() => expect(viewerFields()).toBe("p-1:90"))
		expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveAttribute("data-rotate-wired", "no")
		expect(screen.queryByRole("button", { name: /^Rotate / })).toBeNull()
	})

	it("lets the ENP turn their own signature by the next 90° step", async () => {
		const user = userEvent.setup()
		rows = notaryRows()
		renderNotary()
		await waitFor(() => expect(viewerFields()).toBe("n-1:0:rotatable:signed"))
		expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveAttribute("data-rotate-wired", "yes")
		await acceptConsent(user)
		const [rotate] = await screen.findAllByRole("button", { name: ENP_ROTATE })
		await user.click(rotate!)
		await waitFor(() => expect(rotateSigningField).toHaveBeenCalledTimes(1))
		expect(rotateSigningField).toHaveBeenCalledWith({ scope, fieldId: "n-1", rotation: 90 })
		await waitFor(() => expect(viewerFields()).toBe("n-1:90:rotatable:signed"))
	})

	it("leaves the ENP's rotation as it was when saving fails", async () => {
		const user = userEvent.setup()
		rotateSigningField.mockRejectedValueOnce(new Error("Not now"))
		rows = notaryRows()
		renderNotary()
		await acceptConsent(user)
		const [rotate] = await screen.findAllByRole("button", { name: ENP_ROTATE })
		await user.click(rotate!)
		await waitFor(() => expect(rotateSigningField).toHaveBeenCalledTimes(1))
		expect(viewerFields()).toBe("n-1:0:rotatable:signed")
	})

	it("never offers rotate on the notary's locked certificate slot", async () => {
		rows = [
			{
				...field("cert", "Notary signature — certificate"),
				role: "notary",
				quicksignSignerId: "notary-1",
				purpose: "notary_certificate_signature",
			},
		]
		render(
			<QsignSignerCeremony
				scope={scope}
				signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
				fieldOwnerId="notary-1"
			/>
		)
		await waitFor(() => expect(viewerFields()).toBe("cert:0"))
		expect(screen.queryByRole("button", { name: /^Rotate / })).toBeNull()
	})

	it("hides rotate while it is not the signer's turn", async () => {
		renderPrincipal(true)
		await screen.findAllByText("Waiting for Juan to sign.")
		await waitFor(() => expect(viewerFields()).toBe("p-1:0:signed,p-2:0"))
		expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveAttribute("data-rotate-wired", "no")
		expect(screen.queryByRole("button", { name: /^Rotate / })).toBeNull()
	})
})
