import { existsSync, readFileSync } from "node:fs"
import path from "node:path"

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
 * The files live at `packages/notarial-pdf/assets/notarial`. Vitest and the
 * backend suite both execute this file with `__dirname` set to `src/` (one
 * level below the package root). A Node process that loaded `dist/assets.js`
 * has no `__dirname`, so the search also walks the working directory, the
 * main script, and `node_modules/@repo/notarial-pdf`.
 */
export function notarialAssetDirs(moduleDir: string): string[] {
	return [path.resolve(moduleDir, "../assets/notarial")]
}

function assetCandidates(): string[] {
	const candidates: string[] = []
	// Vitest and the Jest transform set this to `src/`. One level up is the
	// package root, where `assets/notarial` lives. The same relative step
	// works for a CJS `dist/`.
	if (typeof __dirname === "string") candidates.push(...notarialAssetDirs(__dirname))

	const starts = [process.cwd()]
	const entry = process.argv[1]
	if (typeof entry === "string" && entry.length > 0) starts.push(path.dirname(entry))
	for (const start of starts) {
		let dir = start
		for (let depth = 0; depth < 6; depth++) {
			candidates.push(path.join(dir, "assets/notarial"))
			candidates.push(path.join(dir, "packages/notarial-pdf/assets/notarial"))
			candidates.push(path.join(dir, "node_modules/@repo/notarial-pdf/assets/notarial"))
			const parent = path.dirname(dir)
			if (parent === dir) break
			dir = parent
		}
	}
	return candidates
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
