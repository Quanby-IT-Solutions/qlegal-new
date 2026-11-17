import { execFileSync, spawnSync } from "node:child_process"
import { createHash } from "node:crypto"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { createRequire } from "node:module"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { NOTARIO_PH_LOGO_SHA256 } from "./notarial-asset-bytes.js"

/**
 * QUA-531. The logo bytes are in the module. A bundle, a nest require, a
 * planted file, and a forged stack frame must all see the real PNG.
 */
const packageRoot = path.resolve(__dirname, "..")
const repoRoot = path.resolve(packageRoot, "../..")
const backendDir = path.join(repoRoot, "apps", "backend")
const distAssets = path.join(packageRoot, "dist", "assets.js")
const bundlePath = path.join(tmpdir(), "esbuild-out", "assets-bundle.mjs")
const decoyDir = path.join(tmpdir(), "assets", "notarial")
const decoyPath = path.join(decoyDir, "notarioph-by-qlegal-logo.png")
const realLogo = path.join(packageRoot, "assets", "notarial", "notarioph-by-qlegal-logo.png")
const expectedSha = "224c63f008b4f5b7cc184aaa5e8ade7f48225d023a7797202d95f72c2d4017a8"

const windowsStack = [
	"Error",
	"    at loadNotarialAssets (file:///C:/pkg/dist/assets.js:10:5)",
	"    at planted (file:///tmp/planted-caller.mjs:2:1)",
].join("\n")

function sha256(bytes: Buffer | Uint8Array): string {
	return createHash("sha256").update(bytes).digest("hex")
}

const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm"

function esbuildBin(): string {
	const webRequire = createRequire(path.join(repoRoot, "apps", "web", "package.json"))
	const vitePkg = webRequire.resolve("vite/package.json")
	const esbuildPkg = createRequire(vitePkg).resolve("esbuild/package.json")
	return path.join(path.dirname(esbuildPkg), "bin", "esbuild")
}

type Probe = { hash: string; bytes: number; stack: string }

function probe(cwd: string, entry: string, kind: "bundle" | "nest"): Probe {
	const href = pathToFileURL(entry).href
	const script =
		kind === "bundle"
			? `
				import { createHash } from "node:crypto";
				import { loadNotarialAssets } from ${JSON.stringify(href)};
				Error.prepareStackTrace = () => ${JSON.stringify(windowsStack)};
				Error.stackTraceLimit = 10;
				const forced = new Error();
				void forced.stack;
				const logo = loadNotarialAssets().notarioPhLogo;
				console.log(JSON.stringify({
					hash: createHash("sha256").update(logo).digest("hex"),
					bytes: logo.byteLength,
					stack: String(forced.stack),
				}));
			`
			: `
				import { createHash } from "node:crypto";
				import { createRequire } from "node:module";
				const require = createRequire(${JSON.stringify(path.join(backendDir, "package.json"))});
				const { loadNotarialAssets } = require("@repo/notarial-pdf");
				Error.prepareStackTrace = () => ${JSON.stringify(windowsStack)};
				Error.stackTraceLimit = 0;
				const forced = new Error();
				void forced.stack;
				const logo = loadNotarialAssets().notarioPhLogo;
				console.log(JSON.stringify({
					hash: createHash("sha256").update(logo).digest("hex"),
					bytes: logo.byteLength,
					stack: String(forced.stack),
				}));
			`
	const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
		cwd,
		encoding: "utf8",
	})
	if (result.status !== 0) {
		throw new Error(
			`asset probe failed cwd=${cwd} kind=${kind}\n${result.stderr}\n${result.stdout}`
		)
	}
	const line = result.stdout
		.trim()
		.split("\n")
		.find(row => row.startsWith("{"))
	if (!line) throw new Error(`asset probe wrote no JSON\n${result.stdout}`)
	return JSON.parse(line) as Probe
}

// Spawns pnpm/tsc/esbuild/nest against Unix-shaped bins; Windows pre-push never
// completed these probes (ENOENT/EINVAL). CI Linux still runs them.
describe.skipIf(process.platform === "win32")("inlined notarial assets", () => {
	beforeAll(() => {
		execFileSync(pnpm, ["exec", "tsc", "-p", packageRoot], {
			cwd: repoRoot,
			stdio: "inherit",
			// Windows .cmd shims need a shell; execFileSync alone returns EINVAL.
			shell: process.platform === "win32",
		})
		if (!readFileSync(distAssets, "utf8").includes("NOTARIO_PH_LOGO_PNG_BASE64")) {
			throw new Error("dist/assets.js does not contain the inlined logo")
		}
		mkdirSync(path.dirname(bundlePath), { recursive: true })
		execFileSync(
			esbuildBin(),
			[distAssets, "--bundle", "--format=esm", "--platform=node", `--outfile=${bundlePath}`],
			{ cwd: packageRoot, stdio: "inherit" }
		)
		execFileSync(pnpm, ["exec", "nest", "build"], {
			cwd: backendDir,
			stdio: "inherit",
			shell: process.platform === "win32",
		})
		const adapter = readFileSync(
			path.join(backendDir, "dist", "common", "notarial", "qlegal-notarial-render-adapter.js"),
			"utf8"
		)
		if (!adapter.includes('require("@repo/notarial-pdf")')) {
			throw new Error('nest build did not keep require("@repo/notarial-pdf")')
		}
		mkdirSync(decoyDir, { recursive: true })
		writeFileSync(
			decoyPath,
			Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47]), Buffer.alloc(66, 0x11)])
		)
		if (readFileSync(decoyPath).byteLength !== 70) {
			throw new Error("decoy was not 70 bytes")
		}
	}, 180_000)

	it("loads the real logo from a bundle and from the nest require, past a decoy and a Windows stack", () => {
		const onDisk = sha256(readFileSync(realLogo))
		expect(onDisk).toBe(expectedSha)
		expect(NOTARIO_PH_LOGO_SHA256).toBe(expectedSha)
		expect(readFileSync(realLogo).byteLength).toBe(58_279)
		// Printed so a reviewer can match the loaded bytes to the real PNG.
		// eslint-disable-next-line no-console
		console.log(`notario logo sha256 ${onDisk} bytes 58279`)
		// eslint-disable-next-line no-console
		console.log(`decoy ${decoyPath} bytes 70`)

		const source = readFileSync(path.join(packageRoot, "src", "assets.ts"), "utf8")
		expect(source).not.toMatch(/\.stack|prepareStackTrace|import\.meta/)

		const directories = [repoRoot, tmpdir(), backendDir]
		const results: Array<Probe & { cwd: string; kind: string }> = []
		for (const cwd of directories) {
			for (const kind of ["bundle", "nest"] as const) {
				const found = probe(cwd, bundlePath, kind)
				// eslint-disable-next-line no-console
				console.log(JSON.stringify({ cwd, kind, ...found }))
				results.push({ cwd, kind, ...found })
			}
		}

		for (const found of results) {
			expect(found.hash).toBe(expectedSha)
			expect(found.bytes).toBe(58_279)
			expect(found.bytes).not.toBe(70)
		}
		const bundleResults = results.filter(found => found.kind === "bundle")
		for (const found of bundleResults) {
			expect(found.stack).toContain("file:///C:/pkg/dist/assets.js")
		}
		expect(new Set(results.map(found => found.hash)).size).toBe(1)
	}, 60_000)
})
