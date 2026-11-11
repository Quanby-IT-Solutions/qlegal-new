import { BadRequestException, Injectable, UnprocessableEntityException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import { assertUsableForSigning, TrustAnchorStore } from "@repo/signing"

import { withEnpKeystore } from "@/common/signing/enp-keystore"

import type { EnpHandoffContext, QsignEnpHandoff } from "./qsign-signing.ports"

type OpenKeystore = (
	p12Base64: string,
	passphrase: string,
	anchors: TrustAnchorStore | undefined
) => Promise<void>

/**
 * Open the ENP keystore, require a certificate that can sign, and drop the
 * bytes. The passphrase and the p12 are arguments only. They are not logged
 * and not returned.
 */
async function openValidEnpKeystoreReal(
	p12Base64: string,
	passphrase: string,
	anchors: TrustAnchorStore | undefined
): Promise<void> {
	const store = anchors ?? TrustAnchorStore.empty()
	try {
		await withEnpKeystore(p12Base64, passphrase, async keystore => {
			assertUsableForSigning(keystore, { anchors: store, now: new Date() })
		})
	} catch (error) {
		throw certificateFailure(error)
	}
}

let openKeystoreImpl: OpenKeystore = openValidEnpKeystoreReal

export function openValidEnpKeystore(
	p12Base64: string,
	passphrase: string,
	anchors: TrustAnchorStore | undefined
): Promise<void> {
	return openKeystoreImpl(p12Base64, passphrase, anchors)
}

/** Test-only stand-in. Production always uses `withEnpKeystore`. */
export function setOpenValidEnpKeystoreForTest(fn: OpenKeystore | null) {
	if (process.env.NODE_ENV !== "test") {
		throw new Error("ENP keystore test doubles are only available when NODE_ENV is test")
	}
	openKeystoreImpl = fn ?? openValidEnpKeystoreReal
}

/**
 * FEAT-008 entry. The provider check runs first. A qsign document then gets
 * 501 until the notarize pipeline lands. Passphrase and p12 are not arguments
 * here, so this handoff cannot persist them.
 *
 * Callers must invoke this inside the completion transaction and must not
 * record the notary signature when it throws. `UnavailableEnpNotarizationHandoff`
 * does that by throwing before `persistCeremony`.
 */
export function handoffEnpNotarization(signingProvider: string | null): never {
	if (signingProvider !== "qsign") {
		throw new ORPCError("CONFLICT", {
			message: "This document is not using in-house signing in Notario.PH by Qlegal.",
		})
	}
	throw new ORPCError("NOT_IMPLEMENTED", {
		message: "Notarization is not available yet in Notario.PH by Qlegal.",
		data: { code: "NOTARIZE_PENDING_FEAT_008" },
	})
}

/**
 * Default QUA-504 port. Throws 501 and does not call `persistCeremony`, so the
 * completion transaction commits nothing. Replace this provider when the seal
 * pipeline can run on `ctx.tx` and call `persistCeremony` only if that seal
 * will commit with the signature.
 */
@Injectable()
export class UnavailableEnpNotarizationHandoff implements QsignEnpHandoff {
	complete(ctx: EnpHandoffContext, _persistCeremony: () => Promise<void>): Promise<void> {
		handoffEnpNotarization(ctx.signingProvider)
	}
}

export const unavailableEnpNotarizationHandoff = new UnavailableEnpNotarizationHandoff()

function certificateFailure(error: unknown): unknown {
	if (error instanceof ORPCError) return error
	if (error instanceof BadRequestException) {
		return new ORPCError("BAD_REQUEST", { message: safeExceptionMessage(error) })
	}
	if (error instanceof UnprocessableEntityException) {
		return new ORPCError("UNPROCESSABLE_CONTENT", { message: safeExceptionMessage(error) })
	}
	return error
}

function safeExceptionMessage(error: BadRequestException | UnprocessableEntityException): string {
	const body = error.getResponse()
	if (typeof body === "string") return body
	if (body && typeof body === "object" && "message" in body) {
		const message = (body as { message?: unknown }).message
		if (typeof message === "string") return message
	}
	return "The certificate cannot be used for signing in Notario.PH by Qlegal."
}
