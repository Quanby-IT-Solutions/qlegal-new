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
 * Signing opens with the one-time "Review and accept" step, which is modal: while it is up the
 * ceremony behind it is inert, so no rotate control is reachable by role. Clear it first — these
 * tests are about rotation, and QUA-666 consent has its own coverage in the ceremony spec.
 */
async function acceptConsent(user: ReturnType<typeof userEvent.setup>) {
	const gate = await screen.findByRole("dialog", { name: "Review and accept" })
	await user.click(within(gate).getByRole("checkbox", { name: QSIGN_ASSENT_WORDING }))
	await user.click(within(gate).getByRole("button", { name: "Accept and continue" }))
	await waitFor(() => {
		expect(screen.queryByRole("dialog", { name: "Review and accept" })).toBeNull()
	})
}

describe("Signer rotates their own mark (AD4)", () => {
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

	it("offers rotate on signature fields only, on the document and in the list", async () => {
		const user = userEvent.setup()
		renderPrincipal()
		await waitFor(() => expect(viewerFields()).toBe("p-1:0:rotatable:signed,p-2:0"))
		expect(screen.getAllByTestId("qsign-pdf-viewer")[0]).toHaveAttribute("data-rotate-wired", "yes")
		await acceptConsent(user)
		expect(
			(
				await screen.findAllByRole("button", {
					name: "Rotate Maria Santos — Signature 90 degrees clockwise",
				})
			).length
		).toBeGreaterThan(0)
		expect(
			screen.queryByRole("button", { name: "Rotate Maria Santos — Date 90 degrees clockwise" })
		).toBeNull()
	})

	it("saves the next 90° step and keeps the placed signature signed", async () => {
		const user = userEvent.setup()
		renderPrincipal()
		await acceptConsent(user)
		const [rotate] = await screen.findAllByRole("button", {
			name: "Rotate Maria Santos — Signature 90 degrees clockwise",
		})
		await user.click(rotate!)
		await waitFor(() => expect(rotateSigningField).toHaveBeenCalledTimes(1))
		expect(rotateSigningField).toHaveBeenCalledWith({ scope, fieldId: "p-1", rotation: 90 })
		await waitFor(() => expect(viewerFields()).toBe("p-1:90:rotatable:signed,p-2:0"))

		const [again] = await screen.findAllByRole("button", {
			name: "Rotate Maria Santos — Signature 90 degrees clockwise",
		})
		await waitFor(() => expect(again).toBeEnabled())
		await user.click(again!)
		await waitFor(() => expect(rotateSigningField).toHaveBeenCalledTimes(2))
		expect(rotateSigningField.mock.calls[1]?.[0]).toMatchObject({ rotation: 180 })
		await waitFor(() => expect(viewerFields()).toBe("p-1:180:rotatable:signed,p-2:0"))
	})

	it("leaves the rotation as it was when saving fails", async () => {
		const user = userEvent.setup()
		rotateSigningField.mockRejectedValueOnce(new Error("Not now"))
		renderPrincipal()
		await acceptConsent(user)
		const [rotate] = await screen.findAllByRole("button", {
			name: "Rotate Maria Santos — Signature 90 degrees clockwise",
		})
		await user.click(rotate!)
		await waitFor(() => expect(rotateSigningField).toHaveBeenCalledTimes(1))
		expect(viewerFields()).toBe("p-1:0:rotatable:signed,p-2:0")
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
