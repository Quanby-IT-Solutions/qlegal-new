import { render, screen, waitFor } from "@testing-library/react"
import { beforeEach, describe, expect, it, vi } from "vitest"

import type { DocumentVerificationVerified } from "@repo/contracts"

const { fetchPublicVerification, readStoredAccessToken } = vi.hoisted(() => ({
	fetchPublicVerification: vi.fn(),
	readStoredAccessToken: vi.fn(() => null as string | null),
}))

vi.mock("../lib/document-verification-client", () => ({
	fetchPublicVerification,
}))

vi.mock("../lib/document-access-client", () => ({
	DocumentAccessError: class DocumentAccessError extends Error {
		status: number
		code?: string
		needsPassword?: boolean
		constructor(message: string, status: number, code?: string) {
			super(message)
			this.status = status
			this.code = code
		}
	},
	readStoredAccessToken,
	clearAccessToken: vi.fn(),
}))

vi.mock("./qsign-public-verification", () => ({
	QsignPublicVerification: () => <div>Public record</div>,
	QsignVerificationNotFound: () => <div>Not found</div>,
}))

vi.mock("./document-password-card", () => ({
	DocumentPasswordCard: () => <div>Password required</div>,
}))

vi.mock("./qsign-document-verification", () => ({
	QsignDocumentVerification: () => <div>Full record</div>,
}))

vi.mock("./qsign-view-document-options", () => ({
	QsignViewDocumentOptions: () => <div>View options</div>,
}))

vi.mock("./qsign-verifier-code-flow", () => ({
	QsignVerifierCodeFlow: () => <div>Code flow</div>,
}))

vi.mock("./qsign-verifier-document-view", () => ({
	QsignVerifierDocumentView: () => <div>Verifier view</div>,
}))

import { QsignDocumentVerifyContent } from "./qsign-document-verify-content"

const verified = (overrides: Partial<DocumentVerificationVerified> = {}): DocumentVerificationVerified => ({
	status: "verified",
	verificationSessionId: "V-20261213-AAAAA",
	checkedAt: "2026-12-13T00:00:00.000Z",
	verificationCode: "QS-4M386-F9T1P",
	document: {
		title: "Test",
		documentType: "Acknowledgment",
		notarizedAt: "2026-12-13T00:00:00.000Z",
		sealedAt: "2026-12-13T00:00:00.000Z",
	},
	parties: [],
	notary: { name: "Atty. Test", rollNumber: "123" },
	enbEntryNumber: "1-1-12-2026",
	notarialRegistryId: null,
	scSyncStatus: "pending",
	entryVoided: false,
	fullDocumentView: {
		mode: "always",
		expiresAt: null,
		allowed: true,
		viewerIsParty: true,
	},
	hasDocumentPassword: false,
	...overrides,
})

describe("QsignDocumentVerifyContent", () => {
	beforeEach(() => {
		fetchPublicVerification.mockReset()
		readStoredAccessToken.mockReturnValue(null)
	})

	it("opens the full record via cookie for ENB when the viewer is a party (no password card)", async () => {
		fetchPublicVerification.mockResolvedValue(verified())
		render(
			<QsignDocumentVerifyContent code="QS-4M386-F9T1P" channel="enb" scanChannel="enb" />
		)
		await waitFor(() => {
			expect(screen.getByText("Full record")).toBeInTheDocument()
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
	})

	it("shows the password card from ENB only for legacy packages when the viewer is not a party", async () => {
		fetchPublicVerification.mockResolvedValue(
			verified({
				fullDocumentView: {
					mode: "always",
					expiresAt: null,
					allowed: true,
					viewerIsParty: false,
				},
				hasDocumentPassword: true,
			})
		)
		render(
			<QsignDocumentVerifyContent code="QS-4M386-F9T1P" channel="enb" scanChannel="enb" />
		)
		await waitFor(() => {
			expect(screen.getByText("Password required")).toBeInTheDocument()
		})
		expect(screen.queryByText("Full record")).not.toBeInTheDocument()
	})

	it("shows view options for passwordless public visitors who are not parties", async () => {
		fetchPublicVerification.mockResolvedValue(
			verified({
				fullDocumentView: {
					mode: "always",
					expiresAt: null,
					allowed: true,
					viewerIsParty: false,
				},
				hasDocumentPassword: false,
			})
		)
		render(
			<QsignDocumentVerifyContent
				code="QS-4M386-F9T1P"
				channel="verify_page"
				scanChannel="qr_link"
			/>
		)
		await waitFor(() => {
			expect(screen.getByText("View options")).toBeInTheDocument()
		})
		expect(screen.queryByText("Password required")).not.toBeInTheDocument()
	})
})
