/**
 * QA: a sealed snapshot with `signatureImage: null` made the renderer throw
 * `NotarialRenderError: Notary signature is missing`, which surfaced as a raw 500. Every
 * composeRevision caller (backdrop, preview, saveDraft, publish) now gets a 422 ORPCError
 * carrying the renderer's message.
 */

import "@/test-support/signing-spec-env"

import { ORPCError } from "@orpc/server"

import { CertificateLayoutOverflowError, NotarialRenderError } from "@repo/notarial-pdf"

import { composeRevision, revisionRenderErrorToOrpc } from "./revision-composer"

const mockCompose = jest.fn()

jest.mock("@/modules/v1/qsign-signing/qsign-notarize-package", () => ({
	composeQsignUnsignedPackage: (...args: unknown[]) => mockCompose(...args),
	loadNotaryCertificateSignatureInk: jest.fn(),
	withNotaryCertificateInk: (input: unknown) => input,
}))

const INPUT = {
	base: {
		project: { id: "project-1" },
		access: { verificationCode: "QS-AAAA-BBBB" },
		snapshot: { input: { affiants: [{ fullName: "Pedro" }] }, layoutVersion: "v11" },
	},
	sources: {
		originalPdf: new Uint8Array([1]),
		ink: [],
		inkWithText: [],
		ceremonyNotaryInk: null,
		liveNotarialRegistryId: null,
	},
	overrides: { affiants: [], sealCards: {}, textOverlays: [] },
	revisionNumber: 1,
}

async function caught(promise: Promise<unknown>): Promise<unknown> {
	try {
		await promise
	} catch (error) {
		return error
	}
	throw new Error("expected a rejection")
}

describe("T-015 NotarialRenderError mapping", () => {
	beforeEach(() => mockCompose.mockReset())

	it.each(["backdrop", "preview", "publish"] as const)(
		"composeRevision(%s): 'Notary signature is missing' is a 422 with the message, not a 500",
		async mode => {
			mockCompose.mockRejectedValue(new NotarialRenderError("Notary signature is missing"))
			const error = await caught(composeRevision({ ...INPUT, mode } as never))
			expect(error).toBeInstanceOf(ORPCError)
			expect(error).toMatchObject({
				code: "UNPROCESSABLE_CONTENT",
				status: 422,
				message: "Notary signature is missing",
				data: { code: "CERTIFICATE_UNRENDERABLE" },
			})
		}
	)

	it("maps render subclasses (layout overflow) too", () => {
		const overflow = new CertificateLayoutOverflowError({
			edge: "notary block",
			edgeT: 800,
			limitT: 760,
			detail: "6 signers",
		})
		expect(revisionRenderErrorToOrpc(overflow)).toMatchObject({
			code: "UNPROCESSABLE_CONTENT",
			status: 422,
			message: overflow.message,
		})
	})

	it("leaves other errors (ORPCError, unexpected faults) untouched", async () => {
		const orpc = new ORPCError("BAD_REQUEST", { message: "nope" })
		expect(revisionRenderErrorToOrpc(orpc)).toBe(orpc)
		const fault = new Error("disk on fire")
		mockCompose.mockRejectedValue(fault)
		expect(await caught(composeRevision({ ...INPUT, mode: "backdrop" } as never))).toBe(fault)
	})
})
