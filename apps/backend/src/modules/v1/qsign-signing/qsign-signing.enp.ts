import { BadRequestException, Injectable, UnprocessableEntityException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

import {
	assertUsableForSigning,
	CertificateError,
	keystoreSigningKey,
	parseP12,
	releaseKeystore,
	TrustAnchorStore,
	type CertificateSource,
	type CertificateSummary,
	type ParsedKeystore,
	type SigningKey,
} from "@repo/signing"

import { certificateErrorToHttp } from "@/common/signing/enp-keystore"

import type { EnpHandoffContext, QsignEnpHandoff } from "./qsign-signing.ports"

/**
 * In-memory ENP identity for the seal step.
 *
 * The passphrase and the PKCS#12 bytes stay inside the source. `release`
 * wipes that source. Nothing here is written to the database, disk, logs, or
 * a cache.
 */
export type HeldEnpKeystore = {
	signingKey: SigningKey
	certificate: CertificateSummary
	release: () => void
}

type OpenKeystore = (
	p12Base64: string,
	passphrase: string,
	anchors: TrustAnchorStore | undefined
) => Promise<unknown>

/**
 * Session keystore that can sign more than once, then be wiped.
 *
 * `keystoreSigningKey` reloads the source on every signature. The seal step
 * needs that source until PAdES returns. `release` drops the bytes so a later
 * `sign` cannot open them.
 */
class ReleasableSessionSource implements CertificateSource {
	readonly kind = "session-keystore" as const
	private bytes: Uint8Array | null
	private passphrase: string | null

	constructor(bytes: Uint8Array, passphrase: string) {
		this.bytes = bytes
		this.passphrase = passphrase
	}

	load(): Promise<ParsedKeystore> {
		if (!this.bytes || this.passphrase === null) {
			return Promise.reject(
				new CertificateError(
					"MALFORMED",
					"The ENP keystore is no longer available in Notario.PH by Qlegal."
				)
			)
		}
		try {
			return Promise.resolve(parseP12(this.bytes, this.passphrase))
		} catch (error) {
			return Promise.reject(error)
		}
	}

	release(): void {
		if (this.bytes) this.bytes.fill(0)
		this.bytes = null
		this.passphrase = null
	}
}

/**
 * Open the ENP keystore and keep it available until `release`.
 *
 * The passphrase and the p12 are arguments only. They are not logged, not
 * returned, and not stored. Call `release` after the seal step, including
 * when the seal throws.
 */
async function openValidEnpKeystoreReal(
	p12Base64: string,
	passphrase: string,
	anchors: TrustAnchorStore | undefined
): Promise<HeldEnpKeystore> {
	const store = anchors ?? TrustAnchorStore.empty()
	const source = new ReleasableSessionSource(Buffer.from(p12Base64, "base64"), passphrase)
	let keystore: ParsedKeystore | undefined
	try {
		keystore = await source.load()
		// Unset anchors stay a seal-service 422, after the already-sealed 409.
		// Refusing trust here would turn a later unset into a trust error first.
		assertUsableForSigning(keystore, {
			anchors: store,
			now: new Date(),
			requireTrustedChain: store.isConfigured,
		})
		const signingKey = await keystoreSigningKey(source)
		const certificate = keystore.summary
		releaseKeystore(keystore)
		keystore = undefined
		return {
			signingKey,
			certificate,
			release: () => source.release(),
		}
	} catch (error) {
		if (keystore) releaseKeystore(keystore)
		source.release()
		const mapped = error instanceof CertificateError ? certificateErrorToHttp(error) : error
		throw certificateFailure(mapped)
	}
}

let openKeystoreImpl: OpenKeystore = openValidEnpKeystoreReal

export function openValidEnpKeystore(
	p12Base64: string,
	passphrase: string,
	anchors: TrustAnchorStore | undefined
): Promise<unknown> {
	return openKeystoreImpl(p12Base64, passphrase, anchors)
}

export function isHeldEnpKeystore(value: unknown): value is HeldEnpKeystore {
	if (!value || typeof value !== "object") return false
	const held = value as Partial<HeldEnpKeystore>
	return Boolean(held.signingKey && typeof held.release === "function")
}

/** Test-only stand-in. Production always uses `withEnpKeystore`. */
export function setOpenValidEnpKeystoreForTest(fn: OpenKeystore | null) {
	if (process.env.NODE_ENV !== "test") {
		throw new Error("ENP keystore test doubles are only available when NODE_ENV is test")
	}
	openKeystoreImpl = fn ?? openValidEnpKeystoreReal
}

/**
 * Provider gate for a ceremony that has no seal pipeline.
 *
 * A non-qsign document is a conflict. A qsign document that still reaches this
 * function has no seal injected, so it is 501 and the transaction rolls back.
 * The passphrase and the p12 are not arguments here.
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
