import { existsSync, readFileSync } from "node:fs"
import { join, resolve } from "node:path"

/**
 * Files bundled under `apps/backend/assets/pdfa` for the PDF/A Supreme Court copy.
 *
 * - `fonts/`: (used only by the unregistered `pdfa-fonts` provider) Liberation Sans and Serif 2.1.5 (SIL Open Font License 1.1, `fonts/OFL.txt`),
 *   metric-compatible with Helvetica and Times, so layouts measured with the standard metrics
 *   still fit.
 * - `sRGB2014.icc`: the ICC's v2 sRGB profile, freely redistributable (`ICC-LICENSE.txt`).
 *
 * The same relative path works from `src/` (tsx, Jest) and from the Nest build in `dist/`,
 * because both sit four levels below `apps/backend`. The working-directory candidates cover a
 * host that starts the API from the repo root or from `apps/backend`.
 */
const ASSET_CANDIDATES = [
	...(typeof __dirname === "string" ? [resolve(__dirname, "../../../../assets/pdfa")] : []),
	resolve(process.cwd(), "assets/pdfa"),
	resolve(process.cwd(), "apps/backend/assets/pdfa"),
]

let assetDir: string | null | undefined

/** The bundled PDF/A asset directory, or null when the deployment did not ship it. */
export function pdfaAssetDir(): string | null {
	if (assetDir !== undefined) return assetDir
	assetDir = ASSET_CANDIDATES.find(dir => existsSync(join(dir, "sRGB2014.icc"))) ?? null
	return assetDir
}

const cache = new Map<string, Uint8Array>()

/** Bytes of one bundled asset, read once. Throws when the asset directory is missing. */
export function readPdfaAsset(relativePath: string): Uint8Array {
	const cached = cache.get(relativePath)
	if (cached) return cached
	const dir = pdfaAssetDir()
	if (!dir) throw new Error("PDF/A assets (apps/backend/assets/pdfa) are not deployed.")
	const bytes = new Uint8Array(readFileSync(join(dir, relativePath)))
	cache.set(relativePath, bytes)
	return bytes
}

/** Absolute path of the bundled sRGB profile, for Ghostscript. */
export function pdfaIccProfilePath(): string {
	const dir = pdfaAssetDir()
	if (!dir) throw new Error("PDF/A assets (apps/backend/assets/pdfa) are not deployed.")
	return join(dir, "sRGB2014.icc")
}

/** The OutputIntent's condition identifier for the bundled profile. */
export const PDFA_OUTPUT_CONDITION = "sRGB IEC61966-2.1"
