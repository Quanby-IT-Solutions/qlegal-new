import { ORPCError } from "@orpc/client"
import type * as SigningUi from "@repo/signing-ui"
import { cleanup, render, screen, waitFor } from "@testing-library/react"
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"

import type * as SavedSignatureHooks from "../api/saved-signature.hooks"
import { SIGNER_ACCESS_WITHDRAWN_MESSAGE } from "../lib/signer-access-revoked"
import { QsignSignerCeremony } from "./qsign-signer-ceremony"

/**
 * QUA-712: the ENP corrects a signer's email, and the account at the old address
 * must lose the ceremony it has open — not on its next click, but when the
 * force-out arrives (or, for a tab that missed the socket, on the refused refetch).
 */

type RevokedPayload = {
	recipientId: string
	quicksignProjectId: string
	appointmentId: string | null
	accessGeneration: number
}

const revokedHandlers = vi.hoisted(() => new Set<(payload: unknown) => void>())

vi.mock("@/services/ws/ws-client", () => ({
	subscribeQlegalEvent: (event: string, handler: (payload: unknown) => void) => {
		if (event !== "session:signer-access-revoked") return () => undefined
		revokedHandlers.add(handler)
		return () => revokedHandlers.delete(handler)
	},
}))

function emitRevoked(payload: RevokedPayload) {
	for (const handler of revokedHandlers) handler(payload)
}

vi.mock("sonner", () => ({
	toast: Object.assign(vi.fn(), {
		error: vi.fn(),
		success: vi.fn(),
		info: vi.fn(),
		warning: vi.fn(),
	}),
}))

vi.mock("@repo/signing-ui", async importOriginal => {
	const actual = await importOriginal<typeof SigningUi>()
	return {
		...actual,
		PdfViewerWithOverlay: ({ fileUrl }: { fileUrl: string }) => (
			<div data-testid="qsign-pdf-viewer">{fileUrl}</div>
		),
	}
})

vi.mock("@/features/qsign-signing/api/saved-signature.hooks", async importOriginal => ({
	...(await importOriginal<typeof SavedSignatureHooks>()),
	useSavedSignaturesQuery: () => ({ data: { signature: null, initials: null } }),
	useSaveSavedSignatureMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
	useDeleteSavedSignatureMutation: () => ({ mutateAsync: vi.fn(), isPending: false }),
}))

const getSigningDocument = vi.hoisted(() => vi.fn())
const listSigningFields = vi.hoisted(() => vi.fn())

vi.mock("@/services/orpc/client", () => ({
	orpc: {},
	orpcClient: {
		qsignSigning: {
			getSigningDocument: (...args: unknown[]) => getSigningDocument(...args),
			getNotarialBackdrop: vi.fn(async () => {
				throw new ORPCError("NOT_FOUND", { status: 404, message: "no backdrop" })
			}),
			listSigningFields: (...args: unknown[]) => listSigningFields(...args),
			autoFillSigningFields: vi.fn(),
			clearSigningField: vi.fn(),
			rotateSigningField: vi.fn(),
			declineSigning: vi.fn(),
			acceptSigningAssent: vi.fn(async () => ({
				acceptedAt: "2026-11-17T00:00:00.000Z",
				assentVersionId: "policy-v3",
				role: "principal",
				alreadyRecorded: false,
			})),
			signAllSigningFields: vi.fn(),
			completeSigning: vi.fn(),
		},
	},
}))

const scope = { kind: "quicksign" as const, quicksignProjectId: "project-1" }

const principalField = {
	id: "field-principal",
	role: "principal",
	type: "signature",
	quicksignSignerId: "signer-1",
	signerUserId: null,
	label: "Signature",
	page: 1,
	x: 10,
	y: 10,
	width: 120,
	height: 40,
	rotation: 0,
	signed: false,
	signatureValue: null,
	purpose: null,
}

function renderPrincipal(onClose?: () => void) {
	return render(
		<QsignSignerCeremony
			scope={scope}
			signer={{ id: "signer-1", name: "Ada Lovelace", role: "principal" }}
			fieldOwnerId="signer-1"
			otherSignersPending={false}
			onClose={onClose}
		/>
	)
}

describe("QsignSignerCeremony signer access revoked (QUA-712)", () => {
	beforeEach(() => {
		revokedHandlers.clear()
		getSigningDocument.mockReset()
		listSigningFields.mockReset()
		getSigningDocument.mockResolvedValue({ url: "https://files.example/deed.pdf" })
		listSigningFields.mockResolvedValue([principalField])
	})

	afterEach(() => {
		cleanup()
	})

	it("drops the document and shows the withdrawn message when the force-out arrives", async () => {
		renderPrincipal()
		await waitFor(() => expect(listSigningFields).toHaveBeenCalled())
		expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()

		emitRevoked({
			recipientId: "slot-1",
			quicksignProjectId: "project-1",
			appointmentId: null,
			accessGeneration: 2,
		})

		await waitFor(() =>
			expect(screen.getByTestId("qsign-document-unavailable").textContent).toContain(
				SIGNER_ACCESS_WITHDRAWN_MESSAGE
			)
		)
		// Nothing of the document is left on screen.
		expect(screen.queryByTestId("qsign-pdf-viewer")).toBeNull()
		expect(document.body.textContent).not.toContain("files.example/deed.pdf")
	})

	it("ignores a force-out for a different ceremony", async () => {
		renderPrincipal()
		await waitFor(() => expect(listSigningFields).toHaveBeenCalled())

		emitRevoked({
			recipientId: "slot-9",
			quicksignProjectId: "another-project",
			appointmentId: null,
			accessGeneration: 2,
		})

		await Promise.resolve()
		expect(screen.queryByTestId("qsign-document-unavailable")).toBeNull()
	})

	it("shows the same message when a tab that missed the socket refetches and is refused", async () => {
		// No event is ever delivered here: the document load itself comes back 403,
		// which is what QUA-711's cleared user_id produces for the old account.
		getSigningDocument.mockRejectedValue(
			new ORPCError("FORBIDDEN", { status: 403, message: "Only a signer on this document can do that" })
		)
		listSigningFields.mockRejectedValue(
			new ORPCError("FORBIDDEN", { status: 403, message: "Only a signer on this document can do that" })
		)
		renderPrincipal()

		await waitFor(() =>
			expect(screen.getByTestId("qsign-document-unavailable").textContent).toContain(
				SIGNER_ACCESS_WITHDRAWN_MESSAGE
			)
		)
		expect(screen.queryByTestId("qsign-pdf-viewer")).toBeNull()
	})

	it("does not claim withdrawn access when the ceremony is merely closed", async () => {
		getSigningDocument.mockRejectedValue(
			new ORPCError("CONFLICT", { status: 409, message: "This signing was declined" })
		)
		listSigningFields.mockRejectedValue(
			new ORPCError("CONFLICT", { status: 409, message: "This signing was declined" })
		)
		renderPrincipal()

		await waitFor(() => expect(getSigningDocument).toHaveBeenCalled())
		const notice = screen.queryByTestId("qsign-document-unavailable")
		expect(notice?.textContent ?? "").not.toContain(SIGNER_ACCESS_WITHDRAWN_MESSAGE)
	})

	it("stops listening once the tab unmounts", async () => {
		const view = renderPrincipal()
		await waitFor(() => expect(revokedHandlers.size).toBe(1))
		view.unmount()
		expect(revokedHandlers.size).toBe(0)
	})
})
