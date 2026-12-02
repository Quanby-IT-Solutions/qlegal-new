import { BadRequestException, UnprocessableEntityException } from "@nestjs/common"

import {
	CertificateError,
	PdfSanitizeError,
	releaseKeystore,
	SessionKeystoreSource,
	type CertificateRejectionCode,
	type ParsedKeystore,
} from "@repo/signing"

const CLIENT_INPUT_CODES = new Set<CertificateRejectionCode>([
	"WRONG_PASSWORD",
	"MALFORMED",
	"TOO_LARGE",
	"NO_CERTIFICATE",
	"NO_PRIVATE_KEY",
])

export type KeystoreLogger = {
	warn: (message: string) => void
}

/**
 * Open an ENP keystore for one callback, then release it.
 *
 * `SessionKeystoreSource` parses the bytes. `releaseKeystore` runs on success
 * and on throw. `CertificateError` becomes 400 for bad input and 422 when the
 * certificate cannot be used. The logger receives the safe message only.
 */
export async function withEnpKeystore<T>(
	p12Base64: string,
	passphrase: string,
	fn: (keystore: ParsedKeystore) => Promise<T> | T,
	logger?: KeystoreLogger
): Promise<T> {
	const bytes = decodeP12(p12Base64)
	const source = new SessionKeystoreSource(bytes, passphrase)
	let keystore: ParsedKeystore | undefined
	try {
		keystore = await source.load()
		return await fn(keystore)
	} catch (error) {
		if (error instanceof CertificateError) {
			logger?.warn(`ENP keystore refused: ${error.code}. ${error.message}`)
			throw certificateErrorToHttp(error)
		}
		throw error
	} finally {
		if (keystore) releaseKeystore(keystore)
	}
}

export function certificateErrorToHttp(
	error: CertificateError
): BadRequestException | UnprocessableEntityException {
	const body = {
		code: error instanceof PdfSanitizeError ? error.pdfCode : error.code,
		message: error.message,
	}
	if (CLIENT_INPUT_CODES.has(error.code)) return new BadRequestException(body)
	return new UnprocessableEntityException(body)
}

function decodeP12(p12Base64: string): Uint8Array {
	const bytes = Buffer.from(p12Base64, "base64")
	return new Uint8Array(bytes)
}
