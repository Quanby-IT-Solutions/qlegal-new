import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

import { NotarialRenderError } from "./errors.js"
import {
	NOTARIO_PH_HEADER_REFERENCE_LOGO_PNG_BASE64,
	NOTARIO_PH_LOGO_PNG_BASE64,
	QUANBY_LEGAL_HEADER_REFERENCE_LOGO_PNG_BASE64,
	QUANBY_LEGAL_LOGO_PNG_BASE64,
	SUPREME_COURT_SEAL_PNG_BASE64,
} from "./notarial-asset-bytes.js"

export type NotarialAssets = {
	notarioPhLogo: Uint8Array
	quanbyLegalLogo: Uint8Array
	/**
	 * The same two logos as the owner's reference page draws them: 600 x 150
	 * canvases, the Quanby Legal one with its "By: Quanby Solutions, Inc." line.
	 * Layout v11 only; every older version keeps the pair above.
	 */
	notarioPhReferenceHeaderLogo: Uint8Array
	quanbyLegalReferenceHeaderLogo: Uint8Array
	/**
	 * The Supreme Court of the Philippines seal, printed on every notarial
	 * certificate. FIXED by design: the mark of the institution is not a
	 * per-notary upload, so it ships with the application like the logos.
	 */
	supremeCourtSeal: Uint8Array
}

let cached: NotarialAssets | undefined

/**
 * Directory of the source PNGs, next to this package.
 *
 * `loadNotarialAssets` does not read it. The generator
 * `scripts/generate-notarial-asset-bytes.mjs` does, and a caller that already
 * has a path can still use {@link readNotarialAsset}.
 */
export function notarialAssetDirs(moduleDir: string): string[] {
	return [path.resolve(moduleDir, "../assets/notarial")]
}

function pngBytes(base64: string): Uint8Array {
	return Uint8Array.from(Buffer.from(base64, "base64"))
}

/** Read one asset, naming the path in the error when it is missing. */
export function readNotarialAsset(filePath: string): Uint8Array {
	if (!existsSync(filePath)) {
		throw new NotarialRenderError(`Notarial asset not found at ${filePath}`)
	}
	return new Uint8Array(readFileSync(filePath))
}

/**
 * The two logos and the Supreme Court seal.
 *
 * The bytes are the generated module `notarial-asset-bytes.ts`, produced from
 * `assets/notarial`. Nothing here reads `process.cwd()`, `process.argv`, or a
 * stack frame, so a bundle and a planted file cannot redirect the logo.
 */
export function loadNotarialAssets(): NotarialAssets {
	if (cached) return cached

	cached = {
		notarioPhLogo: pngBytes(NOTARIO_PH_LOGO_PNG_BASE64),
		quanbyLegalLogo: pngBytes(QUANBY_LEGAL_LOGO_PNG_BASE64),
		notarioPhReferenceHeaderLogo: pngBytes(NOTARIO_PH_HEADER_REFERENCE_LOGO_PNG_BASE64),
		quanbyLegalReferenceHeaderLogo: pngBytes(QUANBY_LEGAL_HEADER_REFERENCE_LOGO_PNG_BASE64),
		supremeCourtSeal: pngBytes(SUPREME_COURT_SEAL_PNG_BASE64),
	}
	return cached
}
