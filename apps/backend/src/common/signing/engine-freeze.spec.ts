import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import {
	collectEngineFreezePaths,
	compareEngineFreeze,
	ENGINE_FREEZE_MANIFEST_PATH,
	ENGINE_FREEZE_MIRROR_INSTRUCTION,
	ENGINE_FREEZE_SOURCE_SHA,
	engineFreezeHashesRaw,
	findRepoRoot,
	formatEngineFreezeDrift,
	hashEngineBytes,
	hashEngineFile,
	loadEngineFreezeDrifts,
	normalizeCrlfToLf,
	readEngineFreezeManifest,
	type EngineFreezeManifest,
} from "./engine-freeze"

const repoRoot = findRepoRoot(__dirname)

describe("in-process engine freeze (QUA-728)", () => {
	it("matches the committed manifest in under 2 seconds", () => {
		const started = process.hrtime.bigint()
		const drifts = loadEngineFreezeDrifts(repoRoot)
		const elapsedMs = Number(process.hrtime.bigint() - started) / 1e6
		if (drifts.length > 0) throw new Error(formatEngineFreezeDrift(drifts))
		expect(elapsedMs).toBeLessThan(2000)
	})

	it("records the commit this freeze started from", () => {
		const manifestPath = path.join(repoRoot, ENGINE_FREEZE_MANIFEST_PATH)
		const raw = readFileSync(manifestPath)
		expect(raw.includes(0x0d)).toBe(false)
		expect(raw[raw.length - 1]).toBe(0x0a)
		const manifest = readEngineFreezeManifest(manifestPath)
		expect(manifest.sourceSha).toBe(ENGINE_FREEZE_SOURCE_SHA)
		expect(manifest.algorithm).toBe("sha256")
		expect(manifest.files.length).toBeGreaterThan(0)
		const paths = manifest.files.map(file => file.path)
		expect(paths).toEqual([...paths].sort((a, b) => (a < b ? -1 : a > b ? 1 : 0)))
		expect(paths.some(file => file.startsWith("packages/signing/src/"))).toBe(true)
		expect(paths).toContain("apps/backend/src/common/signing/pdf-limits.ts")
		expect(paths).toContain("apps/backend/src/common/signing/seal.provider.ts")
		expect(paths).toContain("apps/backend/src/common/signing/pades-ltv.service.ts")
		expect(paths).toContain("apps/backend/src/modules/v1/qsign-signing/qsign-notarize-package.ts")
		expect(paths.some(file => file.startsWith("apps/backend/src/common/signing/pdfa/"))).toBe(true)
		expect(paths.some(file => file.endsWith(".spec.ts"))).toBe(false)
		expect(paths.some(file => file.endsWith(".pdf"))).toBe(true)
	})

	it("normalizes CRLF to LF for text and hashes PDFs raw", () => {
		const lf = Buffer.from("export const n = 1\n")
		const crlf = Buffer.from("export const n = 1\r\n")
		expect(normalizeCrlfToLf(crlf).equals(lf)).toBe(true)
		expect(hashEngineBytes("keep.ts", crlf)).toBe(hashEngineBytes("keep.ts", lf))
		expect(engineFreezeHashesRaw("keep.ts", crlf)).toBe(false)

		const pdfLf = Buffer.from("%PDF-1.7\n1 0 obj\n")
		const pdfCrlf = Buffer.from("%PDF-1.7\r\n1 0 obj\r\n")
		expect(engineFreezeHashesRaw("sample.pdf", pdfCrlf)).toBe(true)
		expect(hashEngineBytes("sample.pdf", pdfCrlf)).not.toBe(hashEngineBytes("sample.pdf", pdfLf))
	})

	it("names an added, removed, or modified file and tells the author to mirror it", () => {
		const root = mkdtempSync(path.join(tmpdir(), "engine-freeze-"))
		try {
			writeFreezeFile(root, "packages/signing/src/keep.ts", "export const keep = 1\n")
			writeFreezeFile(
				root,
				"apps/backend/src/common/signing/pdfa/flag.ts",
				"export const flag = 1\n"
			)
			writeFreezeFile(
				root,
				"apps/backend/src/common/signing/pdf-limits.ts",
				"export const limits = 1\n"
			)
			writeFreezeFile(
				root,
				"apps/backend/src/common/signing/seal.provider.ts",
				"export const seal = 1\n"
			)
			writeFreezeFile(
				root,
				"apps/backend/src/common/signing/pades-ltv.service.ts",
				"export const ltv = 1\n"
			)
			writeFreezeFile(
				root,
				"apps/backend/src/modules/v1/qsign-signing/qsign-notarize-package.ts",
				"export const pack = 1\n"
			)
			writeFreezeFile(root, "packages/signing/src/keep.spec.ts", "export const skipped = 1\n")
			const manifest = manifestFor(root)

			expect(collectEngineFreezePaths(root).some(file => file.endsWith(".spec.ts"))).toBe(false)
			expect(compareEngineFreeze(root, manifest)).toEqual([])

			writeFreezeFile(root, "packages/signing/src/keep.ts", "export const keep = 2\n")
			expectDrift(root, manifest, "packages/signing/src/keep.ts", "modified")
			writeFreezeFile(root, "packages/signing/src/keep.ts", "export const keep = 1\n")

			writeFreezeFile(root, "packages/signing/src/added.ts", "export const added = 1\n")
			expectDrift(root, manifest, "packages/signing/src/added.ts", "added")
			rmSync(path.join(root, "packages/signing/src/added.ts"))

			rmSync(path.join(root, "packages/signing/src/keep.ts"))
			expectDrift(root, manifest, "packages/signing/src/keep.ts", "removed")
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})
})

function expectDrift(
	root: string,
	manifest: EngineFreezeManifest,
	file: string,
	kind: "added" | "removed" | "modified"
) {
	const drifts = compareEngineFreeze(root, manifest)
	expect(drifts).toEqual([{ kind, path: file }])
	const message = formatEngineFreezeDrift(drifts)
	expect(message).toContain(file)
	expect(message).toContain("qsign-api src/engine/")
	expect(message).toContain("pnpm --filter @repo/backend engine:manifest")
	expect(message).toContain(ENGINE_FREEZE_MIRROR_INSTRUCTION)
}

function manifestFor(root: string): EngineFreezeManifest {
	return {
		sourceSha: ENGINE_FREEZE_SOURCE_SHA,
		algorithm: "sha256",
		files: collectEngineFreezePaths(root).map(relative => ({
			path: relative,
			sha256: hashEngineFile(path.join(root, relative)),
		})),
	}
}

function writeFreezeFile(root: string, relative: string, contents: string) {
	const absolute = path.join(root, relative)
	mkdirSync(path.dirname(absolute), { recursive: true })
	writeFileSync(absolute, contents)
}
