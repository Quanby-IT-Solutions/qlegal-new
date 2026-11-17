import { execFileSync, spawnSync } from "node:child_process"
import {
	existsSync,
	lstatSync,
	mkdirSync,
	mkdtempSync,
	readFileSync,
	rmSync,
	symlinkSync,
	unlinkSync,
} from "node:fs"
import { tmpdir } from "node:os"
import path from "node:path"
import { pathToFileURL } from "node:url"

import { planRuleISeal, ruleISealFont } from "./rule-i-seal.js"

/**
 * The built ESM bundle has no `__dirname`. These processes import a private
 * tsc outDir by absolute path, with a working directory that does not contain
 * pdf-lib. The compile never writes the shared package dist or its
 * tsbuildinfo: a parallel consumer keeps resolving `@repo/notarial-pdf` there.
 */
const packageRoot = path.resolve(__dirname, "..")
const repoRoot = path.resolve(packageRoot, "../..")
const backendDir = path.join(repoRoot, "apps", "backend")
const pnpm = process.platform === "win32" ? "pnpm.cmd" : "pnpm"

let scratch: string | undefined
let probeIndex: string | undefined

type Probe = {
	ok: boolean
	code?: string
	message?: string
	nameSize?: number
	nameLines?: string[]
	logo?: number
}

function probe(cwd: string, fullName: string): Probe {
	if (!probeIndex || !existsSync(probeIndex)) {
		throw new Error(
			`compiled package entry is missing at ${probeIndex ?? "(unset)"}. tsc did not emit it.`
		)
	}
	const href = pathToFileURL(probeIndex).href
	const script = `
		import { assertRuleISealText, planRuleISeal, ruleISealFont, loadNotarialAssets } from ${JSON.stringify(href)};
		const fullName = process.env.SEAL_NAME ?? "";
		const rollNumber = "12345";
		const font = ruleISealFont();
		try {
			assertRuleISealText({ fullName, rollNumber }, font);
			const plan = planRuleISeal({
				fullName,
				rollNumber,
				verification: "https://notario.ph/verify/document",
			}, font);
			const logo = loadNotarialAssets().notarioPhLogo.byteLength;
			console.log(JSON.stringify({
				ok: true,
				nameSize: plan.nameSize,
				nameLines: plan.nameLines,
				logo,
			}));
		} catch (error) {
			const caught = error;
			console.log(JSON.stringify({
				ok: false,
				code: caught && caught.code,
				message: caught && caught.message ? String(caught.message) : String(caught),
			}));
		}
	`
	const result = spawnSync(process.execPath, ["--input-type=module", "-e", script], {
		cwd,
		env: { ...process.env, SEAL_NAME: fullName },
		encoding: "utf8",
	})
	if (result.status !== 0) {
		throw new Error(
			`seal probe failed cwd=${cwd} status=${result.status}\n${result.stderr}\n${result.stdout}`
		)
	}
	const line = result.stdout
		.trim()
		.split("\n")
		.find(row => row.startsWith("{"))
	if (!line)
		throw new Error(`seal probe wrote no JSON cwd=${cwd}\n${result.stdout}\n${result.stderr}`)
	return JSON.parse(line) as Probe
}

// Spawns pnpm/tsc against Unix-shaped bins; Windows pre-push never completed
// this probe (ENOENT/EINVAL). CI Linux still runs it.
describe.skipIf(process.platform === "win32")("Rule I font resolution from dist", () => {
	beforeAll(() => {
		// Compile the package entry this probe imports into a private outDir.
		// Incremental info stays in that directory too, so a stale shared
		// tsbuildinfo cannot skip the emit and this file cannot clobber dist.
		scratch = mkdtempSync(path.join(tmpdir(), "rule-i-seal-"))
		const outDir = path.join(scratch, "out")
		mkdirSync(outDir)
		execFileSync(
			pnpm,
			[
				"exec",
				"tsc",
				"-p",
				packageRoot,
				"--outDir",
				outDir,
				"--incremental",
				"false",
				"--tsBuildInfoFile",
				path.join(scratch, "tsbuildinfo.json"),
			],
			{
				cwd: repoRoot,
				stdio: "inherit",
				// Windows .cmd shims need a shell; execFileSync alone returns EINVAL.
				shell: process.platform === "win32",
			}
		)
		symlinkSync(path.join(packageRoot, "node_modules"), path.join(scratch, "node_modules"), "dir")
		probeIndex = path.join(outDir, "index.js")
		if (!existsSync(probeIndex)) {
			throw new Error(`compiled package entry is missing at ${probeIndex} after tsc.`)
		}
		const entry = readFileSync(probeIndex, "utf8")
		if (!entry.includes("assertRuleISealText")) {
			throw new Error("compiled index.js does not export assertRuleISealText after tsc.")
		}
	}, 120_000)

	afterAll(() => {
		if (!scratch) return
		const link = path.join(scratch, "node_modules")
		try {
			if (lstatSync(link).isSymbolicLink()) unlinkSync(link)
		} catch {
			// The symlink is only there after tsc succeeds.
		}
		rmSync(scratch, { recursive: true, force: true })
		scratch = undefined
		probeIndex = undefined
	})

	it("refuses a 126-character name and accepts a 30-character name from any cwd", () => {
		const longName = "M".repeat(126)
		const shortName = "N".repeat(30)
		expect(longName.length).toBeGreaterThanOrEqual(126)
		expect(shortName).toHaveLength(30)
		const directories = [repoRoot, tmpdir(), backendDir]

		const refusals = directories.map(cwd => probe(cwd, longName))
		for (const refusal of refusals) {
			expect(refusal.ok).toBe(false)
			expect(refusal.code).toBe("SEAL_NAME_TOO_LONG")
			expect(refusal.message ?? "").not.toMatch(/MODULE_NOT_FOUND|Cannot find module/)
		}
		expect(new Set(refusals.map(refusal => refusal.message)).size).toBe(1)

		const fits = directories.map(cwd => probe(cwd, shortName))
		for (const fit of fits) {
			expect(fit.ok).toBe(true)
			expect(fit.code).toBeUndefined()
			expect(fit.logo ?? 0).toBeGreaterThan(0)
		}
		expect(fits.map(fit => ({ nameSize: fit.nameSize, nameLines: fit.nameLines }))).toEqual([
			{ nameSize: fits[0]?.nameSize, nameLines: fits[0]?.nameLines },
			{ nameSize: fits[0]?.nameSize, nameLines: fits[0]?.nameLines },
			{ nameSize: fits[0]?.nameSize, nameLines: fits[0]?.nameLines },
		])

		const local = planRuleISeal(
			{
				fullName: shortName,
				rollNumber: "12345",
				verification: "https://notario.ph/verify/document",
			},
			ruleISealFont()
		)
		expect(fits[0]).toMatchObject({ nameSize: local.nameSize, nameLines: local.nameLines })
	}, 60_000)
})
