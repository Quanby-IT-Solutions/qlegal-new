import { spawnSync } from "node:child_process"
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"

import {
	collectEngineFreezePaths,
	compareEngineFreeze,
	ENGINE_FREEZE_ICC_PROFILE,
	ENGINE_FREEZE_MANIFEST_PATH,
	ENGINE_FREEZE_MIRROR_INSTRUCTION,
	ENGINE_FREEZE_SOURCE_SHA,
	ENGINE_FREEZE_SOURCE_SHA_INVALID,
	ENGINE_FREEZE_SOURCE_SHA_USAGE,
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
		expect(paths).toContain(ENGINE_FREEZE_ICC_PROFILE)
		const icc = manifest.files.find(file => file.path === ENGINE_FREEZE_ICC_PROFILE)
		expect(icc?.sha256).toBe(hashEngineFile(path.join(repoRoot, ENGINE_FREEZE_ICC_PROFILE)))
	})

	it("treats a NUL-free .icc path as a raw hash", () => {
		const bytes = Buffer.from("icc profile text\r\nno nul")
		expect(bytes.includes(0)).toBe(false)
		expect(engineFreezeHashesRaw("x.icc", bytes)).toBe(true)
		expect(hashEngineBytes("x.icc", bytes)).not.toBe(
			hashEngineBytes("x.icc", normalizeCrlfToLf(bytes))
		)
	})

	it("hashes the ICC profile as raw bytes and names it when those bytes change", () => {
		const iccBytes = readFileSync(path.join(repoRoot, ENGINE_FREEZE_ICC_PROFILE))
		expect(engineFreezeHashesRaw(ENGINE_FREEZE_ICC_PROFILE, iccBytes)).toBe(true)
		const withCrlf = Buffer.concat([
			iccBytes.subarray(0, 8),
			Buffer.from("\r\n"),
			iccBytes.subarray(8),
		])
		expect(hashEngineBytes("sRGB2014.icc", withCrlf)).not.toBe(
			hashEngineBytes("sRGB2014.icc", normalizeCrlfToLf(withCrlf))
		)

		const root = mkdtempSync(path.join(tmpdir(), "engine-freeze-icc-"))
		try {
			const relative = ENGINE_FREEZE_ICC_PROFILE
			writeFreezeFile(root, relative, iccBytes)
			const manifest = manifestFor(root)
			expect(compareEngineFreeze(root, manifest)).toEqual([])

			const flipped = Buffer.from(iccBytes)
			flipped[0] = (flipped[0] ?? 0) ^ 0xff
			writeFreezeFile(root, relative, flipped)
			const drifts = compareEngineFreeze(root, manifest)
			expect(drifts).toEqual([{ kind: "modified", path: relative }])
			expect(formatEngineFreezeDrift(drifts)).toContain(relative)

			rmSync(path.join(root, relative))
			expect(compareEngineFreeze(root, manifest)).toEqual([{ kind: "removed", path: relative }])
		} finally {
			rmSync(root, { recursive: true, force: true })
		}
	})

	it("names a qsign-api commit when --source-sha is missing or not 40 lowercase hex characters", () => {
		expect(ENGINE_FREEZE_SOURCE_SHA_USAGE).toContain("40-character qsign-api commit")
		expect(ENGINE_FREEZE_SOURCE_SHA_INVALID).toContain("40-character qsign-api commit")
		expect(ENGINE_FREEZE_SOURCE_SHA_USAGE).not.toContain("notario-qsign")
		expect(ENGINE_FREEZE_SOURCE_SHA_INVALID).not.toContain("notario-qsign")
		const script = readFileSync(
			path.join(repoRoot, "apps/backend/scripts/engine-manifest.ts"),
			"utf8"
		)
		expect(script).toContain("ENGINE_FREEZE_SOURCE_SHA_USAGE")
		expect(script).toContain("ENGINE_FREEZE_SOURCE_SHA_INVALID")
		expect(script).not.toContain("notario-qsign")

		const manifestPath = path.join(repoRoot, ENGINE_FREEZE_MANIFEST_PATH)
		const before = readFileSync(manifestPath)
		const result = spawnSync(
			process.execPath,
			[
				require.resolve("tsx/cli"),
				"apps/backend/scripts/engine-manifest.ts",
				"--source-sha",
				"ABCDEF",
			],
			{ cwd: repoRoot, encoding: "utf8" }
		)
		expect(result.status).not.toBe(0)
		expect(`${result.stderr}${result.stdout}`).toContain(ENGINE_FREEZE_SOURCE_SHA_INVALID)
		expect(`${result.stderr}${result.stdout}`).not.toContain("notario-qsign")
		expect(readFileSync(manifestPath).equals(before)).toBe(true)

		for (const args of [
			["--source-sha"],
			["--source-sha", "--other"],
			["--source-sha", "A".repeat(40)],
		]) {
			const refused = spawnSync(
				process.execPath,
				[require.resolve("tsx/cli"), "apps/backend/scripts/engine-manifest.ts", ...args],
				{ cwd: repoRoot, encoding: "utf8" }
			)
			expect(refused.status).not.toBe(0)
			expect(`${refused.stderr}${refused.stdout}`).toContain(ENGINE_FREEZE_SOURCE_SHA_INVALID)
			expect(`${refused.stderr}${refused.stdout}`).not.toContain("needs a value")
			expect(readFileSync(manifestPath).equals(before)).toBe(true)
		}

		const accepted = spawnSync(
			process.execPath,
			[
				require.resolve("tsx/cli"),
				"apps/backend/scripts/engine-manifest.ts",
				"--source-sha",
				ENGINE_FREEZE_SOURCE_SHA,
			],
			{ cwd: repoRoot, encoding: "utf8" }
		)
		expect(accepted.status).toBe(0)
		expect(readFileSync(manifestPath).equals(before)).toBe(true)
	})

	it("keeps the in-process engine freeze section in the sync template", () => {
		const source = readFileSync(path.join(repoRoot, "scripts/sync-qsign-packages.mjs"), "utf8")
		const templateStart = source.indexOf("const doc = `# QSIGN-SYNC")
		expect(templateStart).toBeGreaterThan(-1)
		const template = source.slice(templateStart)
		expect(template).toContain("## In-process engine freeze")
		expect(template).toContain("Decision D3 freezes this repo's in-process signing engine")
		expect(template).toContain("engine-freeze.manifest.json")
		expect(template).toContain(
			"When this sync changes \\`packages/signing\\`, also mirror into qsign-api \\`src/engine/\\`"
		)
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

function writeFreezeFile(root: string, relative: string, contents: string | Buffer) {
	const absolute = path.join(root, relative)
	mkdirSync(path.dirname(absolute), { recursive: true })
	writeFileSync(absolute, contents)
}
