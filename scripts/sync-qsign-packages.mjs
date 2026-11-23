/**
 * Vendor qsign-platform signing packages into this repo.
 *
 * Default: download the pinned commit tarball with the runner's `gh` auth.
 * `--from-tarball <path>` reads a local tarball instead. Either way, every
 * required path must exist or the script exits non-zero.
 */
import { spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const QSIGN_COMMIT = "2974323e76f5b5b9a9cbd56c88c101d7097a1560"
const QSIGN_REPO = "Quanby-IT-Solutions/qsign-platform"

const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")

const PACKAGE_DIRS = ["packages/signing", "packages/notarial-pdf", "packages/signing-ui"]

const REQUIRED_PATHS = [
	"packages/signing/package.json",
	"packages/signing/tsconfig.json",
	"packages/signing/eslint.config.mjs",
	"packages/signing/vitest.config.ts",
	"packages/signing/turbo.json",
	"packages/signing/package-root.cjs",
	"packages/signing/package-root.d.cts",
	"packages/signing/src/index.ts",
	"packages/signing/anchors/quanby-signing-ca/manifest.json",
	"packages/signing/scripts/ca-init.mjs",
	"packages/signing/scripts/ca-issue-enp.mjs",
	"packages/signing/scripts/local-pki.mjs",
	"packages/notarial-pdf/package.json",
	"packages/notarial-pdf/tsconfig.json",
	"packages/notarial-pdf/eslint.config.mjs",
	"packages/notarial-pdf/vitest.config.ts",
	"packages/notarial-pdf/turbo.json",
	"packages/notarial-pdf/README.md",
	"packages/notarial-pdf/src/index.ts",
	"packages/notarial-pdf/assets/notarial/notarioph-by-qlegal-logo.png",
	"packages/signing-ui/package.json",
	"packages/signing-ui/tsconfig.json",
	"packages/signing-ui/eslint.config.mjs",
	"packages/signing-ui/vitest.config.ts",
	"packages/signing-ui/vitest.setup.ts",
	"packages/signing-ui/turbo.json",
	"packages/signing-ui/README.md",
	"packages/signing-ui/src/index.ts",
	"packages/contracts/src/modules/v1/field-layouts/field-geometry.ts",
	"packages/contracts/src/modules/v1/field-layouts/field-geometry.spec.ts",
	"packages/contracts/src/modules/v1/notarial/jurat-layout.ts",
	"packages/contracts/src/modules/v1/notarial/notarial-render-input.ts",
	"packages/contracts/src/modules/v1/me/seal-limits.ts",
	"packages/contracts/src/modules/v1/signing/signature-value.ts",
	"packages/contracts/src/modules/v1/signing/signature-value.test.ts",
]

const CONTRACT_FILES = [
	"packages/contracts/src/modules/v1/field-layouts/field-geometry.ts",
	"packages/contracts/src/modules/v1/field-layouts/field-geometry.spec.ts",
	"packages/contracts/src/modules/v1/notarial/jurat-layout.ts",
	"packages/contracts/src/modules/v1/notarial/notarial-render-input.ts",
	"packages/contracts/src/modules/v1/me/seal-limits.ts",
	"packages/contracts/src/modules/v1/signing/signature-value.ts",
]

const SKIP_DIRS = new Set(["node_modules", "dist", ".cache", "coverage"])
const TEXT_EXT = new Set([
	".ts",
	".tsx",
	".mts",
	".cts",
	".mjs",
	".cjs",
	".js",
	".json",
	".md",
	".mdx",
])

function fail(message) {
	console.error(message)
	process.exit(1)
}

function parseArgs(argv) {
	let fromTarball = null
	for (let i = 0; i < argv.length; i++) {
		const arg = argv[i]
		if (arg === "--from-tarball") {
			const value = argv[++i]
			if (!value) fail("--from-tarball requires a path")
			fromTarball = value
			continue
		}
		fail(`Unknown argument: ${arg}`)
	}
	return { fromTarball }
}

function manilaDate(now) {
	return new Intl.DateTimeFormat("en-CA", {
		timeZone: "Asia/Manila",
		year: "numeric",
		month: "2-digit",
		day: "2-digit",
	}).format(now)
}

function sha256(buffer) {
	return createHash("sha256").update(buffer).digest("hex")
}

function walkFiles(dir, prefix = "") {
	const files = []
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		if (SKIP_DIRS.has(entry.name)) continue
		const rel = prefix ? `${prefix}/${entry.name}` : entry.name
		const full = path.join(dir, entry.name)
		if (entry.isDirectory()) files.push(...walkFiles(full, rel))
		else if (entry.isFile()) files.push({ rel, full })
	}
	return files
}

function findExtractRoot(extractDir) {
	if (existsSync(path.join(extractDir, "packages/signing/package.json"))) return extractDir
	for (const entry of readdirSync(extractDir, { withFileTypes: true })) {
		if (!entry.isDirectory()) continue
		const nested = path.join(extractDir, entry.name)
		if (existsSync(path.join(nested, "packages/signing/package.json"))) return nested
	}
	return null
}

function fetchTarball(destFile) {
	const result = spawnSync(
		"gh",
		[
			"api",
			"--header",
			"Accept: application/vnd.github+json",
			`repos/${QSIGN_REPO}/tarball/${QSIGN_COMMIT}`,
		],
		{ stdio: ["ignore", "pipe", "pipe"] }
	)
	if (result.error) fail(`gh api failed to start: ${result.error.message}`)
	if (result.status !== 0) {
		const stderr = result.stderr.toString("utf8").trim()
		fail(`gh api repos/${QSIGN_REPO}/tarball/${QSIGN_COMMIT} failed (${result.status}): ${stderr}`)
	}
	writeFileSync(destFile, result.stdout)
}

function expectedText(rel, upstream) {
	let next = upstream.replaceAll("@repo/contracts/", "@repo/qsign-contracts/")
	if (rel === "packages/signing-ui/vitest.config.ts") {
		next = next.replaceAll(
			"../contracts/src/modules/v1/field-layouts/field-geometry.ts",
			"../qsign-contracts/src/modules/v1/field-layouts/field-geometry.ts"
		)
	}
	if (rel === "packages/notarial-pdf/src/boundary.spec.ts") {
		next = next.replaceAll('"@repo/contracts"', '"@repo/qsign-contracts"')
	}
	if (rel.endsWith("/package.json") || rel.endsWith("package.json")) {
		next = next.replaceAll(
			'"@repo/contracts": "workspace:*"',
			'"@repo/qsign-contracts": "workspace:*"'
		)
	}
	if (rel === "packages/signing-ui/package.json") {
		next = next.replaceAll('"jsdom": "^29.1.1"', '"jsdom": "^29.0.1"')
	}
	return next
}

function copyEntry(sourceRoot, rel, manifest) {
	const full = path.join(sourceRoot, rel)
	const buffer = readFileSync(full)
	const hash = sha256(buffer)
	const destRel = rel.startsWith("packages/contracts/")
		? rel.replace("packages/contracts/", "packages/qsign-contracts/")
		: rel
	const dest = path.join(REPO_ROOT, destRel)
	mkdirSync(path.dirname(dest), { recursive: true })
	const ext = path.extname(rel)
	const binary = buffer.includes(0) || !TEXT_EXT.has(ext)
	if (binary) {
		writeFileSync(dest, buffer)
		manifest.push({ path: destRel, sha256: hash, rewritten: false })
		return
	}
	const upstream = buffer.toString("utf8")
	const rewritten = expectedText(rel, upstream)
	if (rewritten !== upstream && rewritten !== expectedText(rel, rewritten)) {
		fail(`Rewrite did not settle for ${rel}`)
	}
	writeFileSync(dest, rewritten)
	manifest.push({ path: destRel, sha256: hash, rewritten: rewritten !== upstream })
}

const SYNC_MD = `# SYNC

Vendored from qsign-platform \`${QSIGN_COMMIT}\`. Do not edit here; change qsign-platform and re-sync.

See [../QSIGN-SYNC.md](../QSIGN-SYNC.md).
`

function writeGenerated(sourceLabel, syncedOn, manifest) {
	const qsignContractsDir = path.join(REPO_ROOT, "packages/qsign-contracts")
	mkdirSync(qsignContractsDir, { recursive: true })

	writeFileSync(
		path.join(qsignContractsDir, "package.json"),
		`${JSON.stringify(
			{
				name: "@repo/qsign-contracts",
				version: "0.0.1",
				description:
					"Vendored qsign contract modules (field geometry, jurat layout, notarial render, seal limits, signature value).",
				author: "",
				private: true,
				license: "UNLICENSED",
				type: "module",
				exports: {
					"./field-geometry": {
						types: "./dist/modules/v1/field-layouts/field-geometry.d.ts",
						import: "./dist/modules/v1/field-layouts/field-geometry.js",
						default: "./dist/modules/v1/field-layouts/field-geometry.js",
					},
					"./jurat-layout": {
						types: "./dist/modules/v1/notarial/jurat-layout.d.ts",
						import: "./dist/modules/v1/notarial/jurat-layout.js",
						default: "./dist/modules/v1/notarial/jurat-layout.js",
					},
					"./notarial-render": {
						types: "./dist/modules/v1/notarial/notarial-render-input.d.ts",
						import: "./dist/modules/v1/notarial/notarial-render-input.js",
						default: "./dist/modules/v1/notarial/notarial-render-input.js",
					},
					"./seal-limits": {
						types: "./dist/modules/v1/me/seal-limits.d.ts",
						import: "./dist/modules/v1/me/seal-limits.js",
						default: "./dist/modules/v1/me/seal-limits.js",
					},
					"./signature-value": {
						types: "./dist/modules/v1/signing/signature-value.d.ts",
						import: "./dist/modules/v1/signing/signature-value.js",
						default: "./dist/modules/v1/signing/signature-value.js",
					},
				},
				scripts: {
					build: "tsc",
					dev: "tsc --watch",
					format: 'prettier --check "src/**/*.ts"',
					"format:fix": 'prettier --write "src/**/*.ts"',
					lint: 'eslint --flag unstable_native_nodejs_ts_config "src/**/*.ts" --fix',
					typecheck: "tsc --noEmit",
					test: "vitest run",
					"test:cov": "vitest run --coverage",
					"test:watch": "vitest",
				},
				dependencies: {
					zod: "catalog:",
				},
				devDependencies: {
					"@repo/eslint-config": "workspace:*",
					"@repo/prettier-config": "workspace:*",
					"@repo/tsconfig": "workspace:*",
					"@types/node": "catalog:",
					"@vitest/coverage-v8": "^4.1.12",
					eslint: "catalog:",
					prettier: "catalog:",
					typescript: "catalog:",
					vitest: "^4.1.12",
				},
				prettier: "@repo/prettier-config",
			},
			null,
			"\t"
		)}\n`
	)

	writeFileSync(
		path.join(qsignContractsDir, "tsconfig.json"),
		`${JSON.stringify(
			{
				extends: "@repo/tsconfig/pkg",
				compilerOptions: {
					baseUrl: "./",
					rootDir: "./src",
					outDir: "./dist",
					types: ["node", "vitest/globals"],
				},
				include: ["src/**/*"],
			},
			null,
			"\t"
		)}\n`
	)

	writeFileSync(
		path.join(qsignContractsDir, "eslint.config.mjs"),
		`import { defineConfig } from "eslint/config"

import { packageConfig } from "@repo/eslint-config/pkg"

export default defineConfig(
	{
		ignores: ["eslint.config.mjs", "dist/**"],
	},
	packageConfig
)
`
	)

	writeFileSync(
		path.join(qsignContractsDir, "vitest.config.ts"),
		`import path from "path"
import { defineConfig } from "vitest/config"

export default defineConfig({
	test: {
		environment: "node",
		globals: true,
		passWithNoTests: true,
		exclude: ["**/node_modules/**", "**/dist/**"],
	},
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "src"),
		},
	},
})
`
	)

	writeFileSync(
		path.join(qsignContractsDir, "turbo.json"),
		`${JSON.stringify(
			{
				$schema: "https://turborepo.com/schema.json",
				extends: ["//"],
				tasks: {
					build: { outputs: ["dist/**"] },
					dev: { cache: false, persistent: true },
					lint: { outputs: [] },
					typecheck: { outputs: [] },
					format: { outputs: [] },
					test: { outputs: [] },
				},
			},
			null,
			"\t"
		)}\n`
	)

	for (const dir of [...PACKAGE_DIRS, "packages/qsign-contracts"]) {
		writeFileSync(path.join(REPO_ROOT, dir, "SYNC.md"), SYNC_MD)
	}

	const formatted = spawnSync(
		"pnpm",
		[
			"exec",
			"prettier",
			"--write",
			"packages/signing/src",
			"packages/notarial-pdf/src",
			"packages/signing-ui/src",
			"packages/qsign-contracts/src",
		],
		{ cwd: REPO_ROOT, stdio: "inherit" }
	)
	if (formatted.status !== 0) fail("prettier --write failed on the vendored sources")

	for (const entry of manifest) {
		const written = readFileSync(path.join(REPO_ROOT, entry.path))
		entry.rewritten = sha256(written) !== entry.sha256
	}

	const rows = manifest
		.slice()
		.sort((a, b) => a.path.localeCompare(b.path))
		.map(entry => `| \`${entry.path}\` | \`${entry.sha256}\` | ${entry.rewritten ? "yes" : ""} |`)
		.join("\n")

	const doc = `# QSIGN-SYNC

- Commit: \`${QSIGN_COMMIT}\`
- Sync date: ${syncedOn} (Asia/Manila)
- Source: ${sourceLabel}
- Upstream: \`${QSIGN_REPO}\` \`dev\`

## In-process engine freeze

Decision D3 freezes this repo's in-process signing engine as the fallback while qsign-api owns engine changes. When \`scripts/sync-qsign-packages.mjs\` changes \`packages/signing\`, also mirror into qsign-api \`src/engine/\` and bump \`apps/backend/src/common/signing/engine-freeze.manifest.json\` with \`pnpm --filter @repo/backend engine:manifest\`. Until that bump, \`engine-freeze.spec.ts\` fails.

## Rewrite rules

1. Every \`@repo/contracts/<sub>\` specifier becomes \`@repo/qsign-contracts/<sub>\` (source, comments, READMEs, vitest alias keys).
2. \`"@repo/contracts": "workspace:*"\` becomes \`"@repo/qsign-contracts": "workspace:*"\`.
3. \`packages/signing-ui/vitest.config.ts\` resolves \`@repo/qsign-contracts/field-geometry\` to \`../qsign-contracts/src/modules/v1/field-layouts/field-geometry.ts\`.
4. \`packages/notarial-pdf/src/boundary.spec.ts\` expects the runtime dependency name \`@repo/qsign-contracts\`, because that test reads \`package.json\` keys.

The SHA-256 column is the upstream bytes, before those rewrites. The script then runs Prettier with this repo's \`@repo/prettier-config\` (print width 100, sorted imports) on the vendored \`src\` trees so \`prettier --check\` passes here. The Rewritten column includes that format.

## Not vendored

- \`packages/contracts/src/modules/v1/signing/signature-value.test.ts\` — it imports \`./signing.schema.js\`, which pulls envelope, field, and org schemas outside the five modules.

## Workspace exception

- Sherif ignores \`pdfjs-dist\` only. \`@repo/signing-ui\` pins 5.4.296, and the web app keeps 6.x.

## Patches

- \`pdfkit>crypto-js\` forced to \`4.2.0\` for GHSA-xwcq-pm8m-c4vf (\`>=4.2.0\`) and GHSA-rg76-677x-56q9 (\`>=4.0.0\`). Path: signing > \`@signpdf/placeholder-plain\` > \`@signpdf/placeholder-pdfkit010\` > pdfkit > crypto-js. \`@signpdf/placeholder-pdfkit010\` does not load pdfkit at runtime; pdfkit is only its auto-installed peer. The pin is in root \`package.json\` \`pnpm.overrides\` and mirrored in \`pnpm-workspace.yaml\` \`overrides\`, because pnpm 10.27 applies the root \`package.json\` map in this repo. Mirrors qsign-platform's existing crypto-js override. CHORE-005 / QUA-513. The sync script does not own these host files; re-sync leaves them in place.
- \`packages/signing-ui/package.json\` \`jsdom\` \`^29.1.1\` to \`^29.0.1\` (D10). Same range as \`apps/web\`, so sherif does not report two jsdom ranges. \`scripts/sync-qsign-packages.mjs\` re-applies this replacement on every sync.
- When this sync changes \`packages/signing\`, also mirror into qsign-api \`src/engine/\` and bump the manifest with \`pnpm --filter @repo/backend engine:manifest\`.

## Upstream bugs carried

- QUA-471 — \`ruleISealFont()\` module resolution.
- QUA-472 — seal display name longer than the Rule I seal fits.
- QUA-488 — \`enp-harness.spec.ts\` hook timeout under parallel turbo.
- QUA-492 — SignerFlow submits \`assentVersionId\`; qsign's contract names the field differently. qlegal defines its own contract. A stray README fence is cosmetic and is carried.

## Upstream manifest

| Path | SHA-256 | Rewritten |
|---|---|---|
${rows}
`
	writeFileSync(path.join(REPO_ROOT, "packages/QSIGN-SYNC.md"), doc)
}

function main() {
	const { fromTarball } = parseArgs(process.argv.slice(2))
	const work = path.join(tmpdir(), `qsign-sync-${QSIGN_COMMIT.slice(0, 8)}`)
	rmSync(work, { recursive: true, force: true })
	mkdirSync(work, { recursive: true })

	let tarball = path.join(work, "qsign.tar.gz")
	let sourceLabel
	if (fromTarball) {
		const resolved = path.resolve(fromTarball)
		if (!existsSync(resolved)) fail(`Tarball not found: ${resolved}`)
		tarball = resolved
		sourceLabel = "pinned tarball supplied to the agent via `--from-tarball`"
		console.log(`sync tarball: ${resolved}`)
	} else {
		fetchTarball(tarball)
		sourceLabel = `\`gh api repos/${QSIGN_REPO}/tarball/${QSIGN_COMMIT}\``
	}

	const extractDir = path.join(work, "extract")
	mkdirSync(extractDir, { recursive: true })
	const extracted = spawnSync("tar", ["-xzf", tarball, "-C", extractDir], { encoding: "utf8" })
	if (extracted.status !== 0) fail(`tar extract failed: ${extracted.stderr}`)

	const sourceRoot = findExtractRoot(extractDir)
	if (!sourceRoot) fail(`Tarball for ${QSIGN_COMMIT} has no packages/signing`)

	const missing = REQUIRED_PATHS.filter(rel => !existsSync(path.join(sourceRoot, rel)))
	if (missing.length > 0) fail(`Missing required path(s):\n${missing.join("\n")}`)

	for (const dir of [...PACKAGE_DIRS, "packages/qsign-contracts"]) {
		rmSync(path.join(REPO_ROOT, dir), { recursive: true, force: true })
	}

	const manifest = []
	for (const packageDir of PACKAGE_DIRS) {
		const files = walkFiles(path.join(sourceRoot, packageDir), packageDir)
		for (const file of files) copyEntry(sourceRoot, file.rel, manifest)
	}
	for (const rel of CONTRACT_FILES) copyEntry(sourceRoot, rel, manifest)

	const syncedOn = manilaDate(new Date())
	writeGenerated(sourceLabel, syncedOn, manifest)
	console.log(`sync source: ${sourceLabel}`)
	console.log(`sync commit: ${QSIGN_COMMIT}`)
	console.log(`sync date: ${syncedOn} (Asia/Manila)`)
	console.log(`upstream files: ${manifest.length}`)
}

main()
