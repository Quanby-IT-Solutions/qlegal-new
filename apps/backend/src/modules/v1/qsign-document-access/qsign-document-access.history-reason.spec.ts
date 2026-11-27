/**
 * T-015 S5: the correction reason (editReason) in document History.
 * Parties, the ENP and Super Admin see it; a Tier 2 (email-code) verifier never reaches History,
 * and the reason is also stripped for a verifier grant (defence in depth).
 */

import "@/test-support/signing-spec-env"

import type { Request } from "express"

import { mintDocumentAccessToken } from "./lib/document-access-token"
import { revisionEventDetailFor } from "./lib/signing-event-labels"
import { QsignDocumentAccessService } from "./qsign-document-access.service"

const ACCESS = {
	id: "access-1",
	enpUserId: "enp-1",
	primaryQuicksignProjectId: "project-1",
	notarizedFileObjectId: "file-1",
} as never

function service() {
	const svc = new QsignDocumentAccessService(
		{} as never,
		{ check: jest.fn().mockResolvedValue(undefined) } as never
	)
	jest.spyOn(svc as never, "requireAccess" as never).mockResolvedValue(ACCESS as never)
	return svc
}

function request(opts: { token?: string; userId?: string } = {}): Request {
	return {
		headers: opts.token ? { authorization: `Bearer ${opts.token}` } : {},
		socket: { remoteAddress: "127.0.0.1" },
		ip: "127.0.0.1",
		...(opts.userId ? { qlegalSessionContext: { userId: opts.userId } } : {}),
	} as unknown as Request
}

const VERIFIER = {
	verificationSessionId: "V-20261127-AAAAA",
	requestId: "request-1",
	email: "outsider@example.test",
	channel: "qr_link" as const,
}

describe("T-015 History correction reason (S5)", () => {
	it("parties, the ENP and Super Admin see the reason", () => {
		const metadata = { reason: "  Misspelled principal name  " }
		for (const viewer of [{}, { verifier: false }]) {
			expect(revisionEventDetailFor(viewer, metadata)).toBe("Misspelled principal name")
		}
	})

	it("a Tier 2 verifier grant gets the reason redacted", () => {
		expect(revisionEventDetailFor({ verifier: true }, { reason: "Misspelled name" })).toBeNull()
	})

	it("History refuses a Tier 2 verifier token (401 password required)", async () => {
		const { token } = mintDocumentAccessToken({
			accessId: "access-1",
			userId: null,
			verifier: VERIFIER,
		})
		const svc = service()
		await expect(svc.authorize("QS-AAAAA-BBBBB", request({ token }))).rejects.toMatchObject({
			status: 401,
		})
	})

	it("the same token is only honoured on the verifier-scoped PDF read", async () => {
		const { token } = mintDocumentAccessToken({
			accessId: "access-1",
			userId: null,
			verifier: VERIFIER,
		})
		const svc = service()
		const verifierGrant = jest
			.spyOn(svc as never, "authorizeVerifier" as never)
			.mockResolvedValue({ access: ACCESS, verifier: true } as never)
		await expect(
			svc.authorize("QS-AAAAA-BBBBB", request({ token }), { verifierScope: true })
		).resolves.toMatchObject({ verifier: true })
		expect(verifierGrant).toHaveBeenCalled()
	})

	it("the ENP's own session reads History as a party (reason kept)", async () => {
		const svc = service()
		const grant = await svc.authorize("QS-AAAAA-BBBBB", request({ userId: "enp-1" }))
		expect(grant.verifier).toBeUndefined()
		expect(revisionEventDetailFor(grant, { reason: "Misspelled name" })).toBe("Misspelled name")
	})

	it("a password (Tier 1) token is not a verifier grant (reason kept)", async () => {
		const { token } = mintDocumentAccessToken({ accessId: "access-1", userId: null })
		const svc = service()
		const grant = await svc.authorize("QS-AAAAA-BBBBB", request({ token }))
		expect(grant.verifier).toBeUndefined()
		expect(revisionEventDetailFor(grant, { reason: "Misspelled name" })).toBe("Misspelled name")
	})
})
