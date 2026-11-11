import { existsSync, readFileSync } from "node:fs"
import path from "node:path"
import { fileURLToPath } from "node:url"

import { NotarialRenderError } from "./errors.js"

export type NotarialAssets = {
	notarioPhLogo: Uint8Array
	quanbyLegalLogo: Uint8Array
	/**
	 * The Supreme Court of the Philippines seal, printed on every notarial
	 * certificate. FIXED by design: the mark of the institution is not a
	 * per-notary upload, so it ships with the application like the logos.
	 */
	supremeCourtSeal: Uint8Array
}

const NOTARIO_FILE = "notarioph-by-qlegal-logo.png"
const QUANBY_FILE = "quanby-legal-logo.png"
const SC_SEAL_FILE = "supreme-court-seal.png"

let cached: NotarialAssets | undefined

/**
 * Directories that may hold the bundled logos and the Supreme Court seal.
 *
 * The files live at `packages/notarial-pdf/assets/notarial`, one level above
 * both `src/` (Vitest and the backend Jest transform) and `dist/` (the ESM
 * build). The directory is this module's own location, never `process.cwd()`
 * or `process.argv`.
 */
export function notarialAssetDirs(moduleDir: string): string[] {
	return [path.resolve(moduleDir, "../assets/notarial")]
}

/**
 * Directory of this file.
 *
 * Jest and Vitest set `__dirname`. The ESM `dist` build does not, and
 * `import.meta` is a syntax error after the backend's ts-jest CJS transform,
 * so the dist path is taken from this function's own stack frame.
 */
function moduleDirectory(): string {
	if (typeof __dirname === "string") return __dirname
	const stack = new Error().stack ?? ""
	for (const line of stack.split("\n")) {
		const fileUrl = /\(?(file:\/\/[^:)]+):\d+:\d+\)?/.exec(line)
		if (fileUrl?.[1]) return path.dirname(fileURLToPath(fileUrl[1]))
		const plain = /\(?(\/[^:)]+\.(?:js|mjs|cjs|ts)):\d+:\d+\)?/.exec(line)
		if (plain?.[1]) return path.dirname(plain[1])
	}
	throw new NotarialRenderError(
		"Notarial assets could not be located from this module. The package does not search the working directory."
	)
}

function assetCandidates(): string[] {
	return notarialAssetDirs(moduleDirectory())
}

/** Read one asset, naming the path in the error when it is missing. */
export function readNotarialAsset(filePath: string): Uint8Array {
	if (!existsSync(filePath)) {
		throw new NotarialRenderError(`Notarial asset not found at ${filePath}`)
	}
	return new Uint8Array(readFileSync(filePath))
}

/**
 * The two logos, read once per process.
 *
 * The first directory that exists wins. A missing file still names the path
 * that was opened.
 */
export function loadNotarialAssets(): NotarialAssets {
	if (cached) return cached

	const dirs = assetCandidates()
	const dir = dirs.find(candidate => existsSync(path.join(candidate, NOTARIO_FILE)))
	if (!dir) {
		throw new NotarialRenderError(`Notarial assets not found. Tried: ${dirs.join(", ")}`)
	}

	cached = {
		notarioPhLogo: readNotarialAsset(path.join(dir, NOTARIO_FILE)),
		quanbyLegalLogo: readNotarialAsset(path.join(dir, QUANBY_FILE)),
		supremeCourtSeal: readNotarialAsset(path.join(dir, SC_SEAL_FILE)),
	}
	return cached
}
