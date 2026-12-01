import { cleanup, render, screen, waitFor, within } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import { QSIGN_ASSENT_VERSION_ID, QSIGN_ASSENT_WORDING } from "../lib/assent"
import { QsignSignerCeremony } from "./qsign-signer-ceremony"

const autoFillSigningFields = vi.fn()
const clearSigningField = vi.fn()
const signSigningField = vi.fn()
const signAllSigningFields = vi.fn()
const completeSigning = vi.fn()
let rows: Array<Record<string, unknown>> = []
/** Ids the fake server fills for the next auto-fill call, after the one signed. */
let filledAlongside: string[] = []

vi.mock("@repo/signing-ui", async importOriginal => {
	const actual = await importOriginal<typeof import("@repo/signing-ui")>()
	return {
		...actual,
		PdfViewerWithOverlay: ({
			fields,
			currentFieldId,
		}: {
			fields: { id: string; signed?: boolean }[]
			currentFieldId?: string
		}) => (
			<div
				data-testid="qsign-pdf-viewer"
				data-current={currentFieldId ?? ""}
				data-fields={fields.map(f => `${f.id}${f.signed ? ":signed" : ""}`).join(",")}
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
			signSigningField: (...args: unknown[]) => signSigningField(...args),
			signAllSigningFields: (...args: unknown[]) => signAllSigningFields(...args),
			autoFillSigningFields: (...args: unknown[]) => autoFillSigningFields(...args),
			clearSigningField: (...args: unknown[]) => clearSigningField(...args),
			declineSigning: vi.fn(),
			acceptSigningAssent: vi.fn(async () => ({
				acceptedAt: "2026-01-01T00:00:00.000Z",
				assentVersionId: QSIGN_ASSENT_VERSION_ID,
				role: "principal",
				alreadyRecorded: false,
			})),
			completeSigning: (...args: unknown[]) => completeSigning(...args),
		},
	},
}))

const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

function field(
	id: string,
	label: string,
	signed = false,
	role = "notary",
	owner = "notary-1",
	type = "signature",
	purpose: string | null = null
) {
	return {
		id,
		role,
		type,
		quicksignSignerId: owner,
		signerUserId: null,
		label,
		page: 1,
		x: 10,
		y: 10,
		width: 40,
		height: 16,
		rotation: 0,
		signed,
		signatureValue: signed ? "Elena Reyes" : undefined,
		purpose,
	}
}

function renderEnp(otherSignersPending = false, notYourTurn = false, waitingForText?: string) {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "enp-user", name: "Atty. Elena Reyes", role: "enp" }}
			fieldOwnerId="notary-1"
			otherSignersPending={otherSignersPending}
			notYourTurn={notYourTurn}
			waitingForText={waitingForText}
		/>
	)
}

function renderPrincipal() {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "u-1", name: "Maria Santos", role: "principal" }}
			fieldOwnerId="signer-1"
		/>
	)
}

function viewerFields() {
	return screen.getAllByTestId("qsign-pdf-viewer")[0]?.getAttribute("data-fields")
}

/** QUA-666 consent: the rail checkbox, replaced by a confirmation line once recorded. */
async function acceptConsent(user: ReturnType<typeof userEvent.setup>) {
	const accepted = `Signing terms accepted (version ${QSIGN_ASSENT_VERSION_ID})`
	if (screen.queryAllByText(accepted).length > 0) return
	const boxes = await screen.findAllByRole("checkbox", { name: QSIGN_ASSENT_WORDING })
	await user.click(boxes[0]!)
	await waitFor(() => expect(screen.queryAllByText(accepted).length).toBeGreaterThan(0))
}

async function typeMark(user: ReturnType<typeof userEvent.setup>, text = "Elena Reyes") {
	await user.click(await screen.findByRole("tab", { name: "Type" }))
	await user.type(screen.getByLabelText("Type your signature"), text)
}

const principal = (id: string, type: string, signed = false) =>
	field(id, "Stored label", signed, "principal", "signer-1", type)

describe("Auto-fill a signer's fields from their first mark", () => {
	beforeEach(() => {
		autoFillSigningFields.mockReset()
		clearSigningField.mockReset()
		signSigningField.mockReset()
		signAllSigningFields.mockReset()
		completeSigning.mockReset()
		filledAlongside = []
		rows = [field("f-1", "Notary signature"), field("f-2", "Signature 3")]
		autoFillSigningFields.mockImplementation(async (input: { fieldId: string }) => {
			const ids = [input.fieldId, ...filledAlongside]
			rows = rows.map(row =>
				ids.includes(row.id as string)
					? { ...row, signed: true, signatureValue: "Elena Reyes" }
					: row
			)
			return { batchId: ids.length > 1 ? "b-1" : null, signedFieldIds: ids, fields: [] }
		})
		clearSigningField.mockImplementation(async (input: { fieldId: string }) => {
			rows = rows.map(row =>
				row.id === input.fieldId ? { ...row, signed: false, signatureValue: undefined } : row
			)
			return rows.find(row => row.id === input.fieldId)
		})
	})
	afterEach(() => cleanup())

	it("no longer offers a Sign all my fields button", async () => {
		const user = userEvent.setup()
		renderEnp()
		await acceptConsent(user)
		await screen.findAllByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" })
		expect(screen.queryByRole("button", { name: /Sign all my fields/ })).toBeNull()
		expect(screen.queryByText(/highlighted on the document/)).toBeNull()
	})

	it("principal: the first signature fills their other signature fields, not their initials", async () => {
		const user = userEvent.setup()
		rows = [
			principal("p-1", "signature"),
			principal("p-2", "signature"),
			principal("p-3", "initials"),
			field("other", "Witness", false, "witness", "signer-2"),
		]
		filledAlongside = ["p-2"]
		renderPrincipal()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Maria Santos — Signature 1" }))[0]!
		)
		expect(await screen.findByText(/also fills your 1 other signature field/)).toBeInTheDocument()
		await typeMark(user, "Maria Santos")
		await user.click(await screen.findByRole("button", { name: "Apply to 2 fields" }))
		await waitFor(() => expect(autoFillSigningFields).toHaveBeenCalledTimes(1))
		expect(autoFillSigningFields).toHaveBeenCalledWith(
			expect.objectContaining({
				scope,
				fieldId: "p-1",
				signatureType: "typed",
				signatureValue: "Maria Santos",
			})
		)
		expect(signSigningField).not.toHaveBeenCalled()
		expect(signAllSigningFields).not.toHaveBeenCalled()
		// The witness's field is a peer field (#1009): listed read-only, never filled.
		await waitFor(() => expect(viewerFields()).toBe("p-1:signed,p-2:signed,p-3,other"))
		// Progress and Next field treat the auto-filled field as done.
		expect(screen.getAllByText("2 of 3 fields").length).toBeGreaterThan(0)
		const dock = screen.getByRole("dialog", { name: "Signing dock" })
		await user.click(within(dock).getByRole("button", { name: "Next field" }))
		await waitFor(() =>
			expect(screen.getAllByTestId("qsign-pdf-viewer").at(-1)).toHaveAttribute(
				"data-current",
				"p-3"
			)
		)
	})

	it("principal: the first initials fill only their other initials", async () => {
		const user = userEvent.setup()
		rows = [
			principal("p-1", "signature", true),
			principal("p-2", "initials"),
			principal("p-3", "initials"),
		]
		filledAlongside = ["p-3"]
		renderPrincipal()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Maria Santos — Initials 1" }))[0]!
		)
		expect(await screen.findByText(/also fills your 1 other initials field/)).toBeInTheDocument()
		// Initials use their own capitals-only input (acd968248), not the signature Type tab.
		await user.type(await screen.findByLabelText("Initials"), "ms")
		await user.click(await screen.findByRole("button", { name: "Apply to 2 fields" }))
		await waitFor(() => expect(viewerFields()).toBe("p-1:signed,p-2:signed,p-3:signed"))
		expect(autoFillSigningFields.mock.calls[0]?.[0]).toMatchObject({ fieldId: "p-2" })
	})

	it("principal: a later signature applies to one field only", async () => {
		const user = userEvent.setup()
		rows = [principal("p-1", "signature", true), principal("p-2", "signature")]
		renderPrincipal()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Maria Santos — Signature 2" }))[0]!
		)
		await typeMark(user, "Maria Santos")
		expect(screen.queryByText(/also fills/)).toBeNull()
		await user.click(await screen.findByRole("button", { name: "Apply signature" }))
		await waitFor(() => expect(autoFillSigningFields).toHaveBeenCalledTimes(1))
	})

	it("principal: never counts the notary certificate field", async () => {
		const user = userEvent.setup()
		rows = [
			principal("p-1", "signature"),
			field(
				"cert",
				"Notary signature — certificate",
				false,
				"notary",
				"notary-1",
				"signature",
				"notary_certificate_signature"
			),
		]
		renderPrincipal()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Maria Santos — Signature" }))[0]!
		)
		await typeMark(user, "Maria Santos")
		expect(screen.queryByText(/also fills/)).toBeNull()
		expect(await screen.findByRole("button", { name: "Apply signature" })).toBeEnabled()
		// The certificate slot is the ENP's: since #1009 it shows as a peer field, read-only,
		// and the "also fills" count above already proved it is not the principal's to fill.
		expect(viewerFields()).toBe("p-1,cert")
	})

	it("ENP: the first signature also fills their notary certificate field", async () => {
		const user = userEvent.setup()
		rows = [
			field("f-1", "Notary signature"),
			field(
				"cert",
				"Notary signature — certificate",
				false,
				"notary",
				"notary-1",
				"signature",
				"notary_certificate_signature"
			),
		]
		filledAlongside = ["cert"]
		renderEnp()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Atty. Elena Reyes — Signature" }))[0]!
		)
		expect(await screen.findByText(/also fills your 1 other signature field/)).toBeInTheDocument()
		await typeMark(user)
		await user.click(await screen.findByRole("button", { name: "Apply to 2 fields" }))
		await waitFor(() => expect(viewerFields()).toBe("f-1:signed,cert:signed"))
		expect(autoFillSigningFields.mock.calls[0]?.[0]).toMatchObject({ fieldId: "f-1" })
	})

	it("redo: replaces the mark on one field and leaves the others signed", async () => {
		const user = userEvent.setup()
		rows = [field("f-1", "Notary signature", true), field("f-2", "Signature 3", true)]
		renderEnp()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Redo Atty. Elena Reyes — Signature 1" }))[0]!
		)
		expect(await screen.findByText(/for this field only/)).toBeInTheDocument()
		await typeMark(user)
		await user.click(await screen.findByRole("button", { name: "Apply signature" }))
		await waitFor(() => expect(autoFillSigningFields).toHaveBeenCalledTimes(1))
		expect(clearSigningField).toHaveBeenCalledWith({ scope, fieldId: "f-1" })
		expect(clearSigningField.mock.invocationCallOrder[0]!).toBeLessThan(
			autoFillSigningFields.mock.invocationCallOrder[0]!
		)
		expect(autoFillSigningFields.mock.calls[0]?.[0]).toMatchObject({ fieldId: "f-1" })
		await waitFor(() => expect(viewerFields()).toBe("f-1:signed,f-2:signed"))
	})

	it("redo: cancelling keeps the old mark", async () => {
		const user = userEvent.setup()
		rows = [field("f-1", "Notary signature", true), field("f-2", "Signature 3", true)]
		renderEnp()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Redo Atty. Elena Reyes — Signature 2" }))[0]!
		)
		const dialog = await screen.findByRole("dialog")
		await user.click(within(dialog).getByRole("button", { name: "Cancel" }))
		expect(clearSigningField).not.toHaveBeenCalled()
		expect(viewerFields()).toBe("f-1:signed,f-2:signed")
	})

	it("leaves fields unsigned when the mark fails to save", async () => {
		const user = userEvent.setup()
		autoFillSigningFields.mockRejectedValueOnce(new Error("Not now"))
		renderEnp()
		await acceptConsent(user)
		await user.click(
			(await screen.findAllByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" }))[0]!
		)
		await typeMark(user)
		await user.click(await screen.findByRole("button", { name: "Apply to 2 fields" }))
		await waitFor(() => expect(autoFillSigningFields).toHaveBeenCalledTimes(1))
		expect(viewerFields()).not.toContain("signed")
	})

	it("hides every Sign and Redo button and Sign next when it is not their turn", async () => {
		rows = [field("f-1", "Notary signature", true), field("f-2", "Signature 3")]
		renderEnp(false, true, "Waiting for Maria Santos to sign.")
		const banners = await screen.findAllByText("Waiting for Maria Santos to sign.")
		expect(banners.length).toBeGreaterThan(0)
		expect(screen.queryByRole("button", { name: /^Sign Atty\. Elena Reyes/ })).toBeNull()
		expect(screen.queryByRole("button", { name: /^Redo / })).toBeNull()
		expect(screen.queryByRole("button", { name: "Sign next" })).toBeNull()
		// The fields stay visible, read-only, so the signer can still review the document.
		await waitFor(() => expect(viewerFields()).toBe("f-1:signed,f-2"))
		expect(autoFillSigningFields).not.toHaveBeenCalled()
	})

	it("hides Redo while earlier signers are still pending", async () => {
		rows = [field("f-1", "Notary signature", true)]
		renderEnp(true)
		await screen.findAllByText(/Waiting for parties|Waiting for signers/)
		expect(screen.queryByRole("button", { name: /^Redo / })).toBeNull()
	})

	it("falls back to a generic banner when the roster names nobody", async () => {
		renderEnp(false, true)
		expect((await screen.findAllByText("It is not your turn to sign yet.")).length).toBeGreaterThan(
			0
		)
		expect(
			screen.queryByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" })
		).toBeNull()
	})

	it("shows per-field Sign buttons and no banner once it is their turn", async () => {
		renderEnp(false, false, "Waiting for Maria Santos to sign.")
		expect(
			(await screen.findAllByRole("button", { name: "Sign Atty. Elena Reyes — Signature 1" }))
				.length
		).toBeGreaterThan(0)
		expect(screen.queryByText("Waiting for Maria Santos to sign.")).toBeNull()
		expect(screen.queryByText("Not your turn yet")).toBeNull()
	})

	it("labels each field with the signer's name, numbering repeats", async () => {
		renderEnp()
		expect((await screen.findAllByText("Atty. Elena Reyes — Signature 1")).length).toBeGreaterThan(
			0
		)
		expect(screen.getAllByText("Atty. Elena Reyes — Signature 2").length).toBeGreaterThan(0)
		expect(screen.queryByText("Notary signature")).toBeNull()
		expect(screen.queryByText("Signature 3")).toBeNull()
	})

	it("names the notary on the locked certificate slot", async () => {
		rows = [
			field(
				"c-1",
				"Notary signature — certificate",
				false,
				"notary",
				"notary-1",
				"signature",
				"notary_certificate_signature"
			),
		]
		renderEnp()
		expect(
			(
				await screen.findAllByRole("button", {
					name: "Sign Notary Atty. Elena Reyes — Certificate",
				})
			).length
		).toBeGreaterThan(0)
	})
})
