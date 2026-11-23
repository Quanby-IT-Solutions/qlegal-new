import { existsSync, readFileSync, writeFileSync } from "node:fs"
import path from "node:path"

import {
	collectEngineFreezePaths,
	ENGINE_FREEZE_MANIFEST_PATH,
	ENGINE_FREEZE_SOURCE_SHA_INVALID,
	ENGINE_FREEZE_SOURCE_SHA_USAGE,
	findRepoRoot,
	hashEngineFile,
	type EngineFreezeManifest,
} from "../src/common/signing/engine-freeze"

/**
 * Writes the in-process engine freeze manifest.
 *
 * The collector and the hash live in engine-freeze.ts. This file is TypeScript
 * run with the backend's existing tsx binary (`pnpm --filter @repo/backend engine:manifest`)
 * so the spec and the generator share one implementation. QUA-728 named an `.mjs`
 * script; this `.ts` entry is the accepted stand-in for that reason.
 *
 * A later run keeps `sourceSha` unless `--source-sha` is passed.
 */

const repoRoot = findRepoRoot(path.resolve(__dirname, "../../.."))
const manifestPath = path.join(repoRoot, ENGINE_FREEZE_MANIFEST_PATH)
const sourceSha = resolveSourceSha(manifestPath)
const files = collectEngineFreezePaths(repoRoot).map(relative => ({
	path: relative,
	sha256: hashEngineFile(path.join(repoRoot, relative)),
}))

const manifest: EngineFreezeManifest = {
	sourceSha,
	algorithm: "sha256",
	files,
}

const json = `${JSON.stringify(manifest, null, "\t")}\n`.replace(/\r\n/g, "\n")
if (json.includes("\r")) {
	console.error("engine manifest writer produced a CR byte")
	process.exit(1)
}
writeFileSync(manifestPath, json)
console.log(`wrote ${ENGINE_FREEZE_MANIFEST_PATH} (${files.length} files, sourceSha ${sourceSha})`)

function resolveSourceSha(existingManifest: string): string {
	const fromArg = readArg("--source-sha")
	if (fromArg) return requireFullSha(fromArg)
	if (existsSync(existingManifest)) {
		const parsed = JSON.parse(readFileSync(existingManifest, "utf8")) as { sourceSha?: unknown }
		if (typeof parsed.sourceSha === "string") return requireFullSha(parsed.sourceSha)
	}
	console.error(ENGINE_FREEZE_SOURCE_SHA_USAGE)
	process.exit(1)
}

function requireFullSha(value: string): string {
	if (!/^[0-9a-f]{40}$/.test(value)) {
		console.error(ENGINE_FREEZE_SOURCE_SHA_INVALID)
		process.exit(1)
	}
	return value
}

function readArg(name: string): string | undefined {
	const argv = process.argv.slice(2)
	const index = argv.indexOf(name)
	if (index === -1) return undefined
	const value = argv[index + 1]
	if (value === undefined || value.startsWith("--")) {
		console.error(
			name === "--source-sha" ? ENGINE_FREEZE_SOURCE_SHA_INVALID : `${name} needs a value`
		)
		process.exit(1)
	}
	return value
}
