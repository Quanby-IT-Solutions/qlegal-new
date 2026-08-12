import { readdir, readFile, stat } from "node:fs/promises"
import { relative, resolve } from "node:path"

const root = process.cwd()
const scanRoot = resolve(root)
const extensions = new Set([".ts", ".tsx"])
const ignoredDirs = new Set([".next", ".turbo", "coverage", "node_modules", "public"])
const heavyImports = [
	"@hugeicons/core-free-icons",
	"motion/react",
	"nextstepjs",
	"@livekit/components-react",
	"recharts",
	"pdf-lib",
	"@mux/mux-player-react",
	"gsap",
]

const hotPathPrefixes = [
	"app/",
	"core/",
	"features/auth/",
	"features/navigation/",
	"features/landing/",
	"features/appointments/",
]

function hasTrackedExtension(filePath) {
	return [...extensions].some(extension => filePath.endsWith(extension))
}

function isHotPath(filePath) {
	return hotPathPrefixes.some(prefix => filePath.startsWith(prefix))
}

async function collectFiles(dir) {
	const entries = await readdir(dir, { withFileTypes: true })
	const files = []

	for (const entry of entries) {
		const fullPath = resolve(dir, entry.name)
		if (entry.isDirectory()) {
			if (!ignoredDirs.has(entry.name)) {
				files.push(...(await collectFiles(fullPath)))
			}
			continue
		}

		if (entry.isFile() && hasTrackedExtension(entry.name)) {
			files.push(fullPath)
		}
	}

	return files
}

function countOccurrences(source, token) {
	const escapedToken = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")
	const importPattern = new RegExp(
		`(?:from\\s+["']${escapedToken}["']|import\\s*\\(\\s*["']${escapedToken}["']\\s*\\)|import\\s+["']${escapedToken}["'])`,
		"g"
	)
	return [...source.matchAll(importPattern)].length
}

async function directorySize(path) {
	const pathStat = await stat(path)
	if (!pathStat.isDirectory()) {
		return pathStat.size
	}

	let total = 0
	const entries = await readdir(path, { withFileTypes: true })
	for (const entry of entries) {
		const fullPath = resolve(path, entry.name)
		if (entry.isDirectory()) {
			total += await directorySize(fullPath)
		} else if (entry.isFile()) {
			total += (await stat(fullPath)).size
		}
	}
	return total
}

const packageSizeByImport = new Map()
for (const importName of heavyImports) {
	const packagePath = resolve(root, "node_modules", importName)
	try {
		packageSizeByImport.set(importName, await directorySize(packagePath))
	} catch {
		packageSizeByImport.set(importName, null)
	}
}

const files = (await collectFiles(scanRoot)).sort()
const results = new Map(
	heavyImports.map(importName => [
		importName,
		{ importSites: 0, files: new Map(), hotPathFiles: new Map() },
	])
)

for (const file of files) {
	const source = await readFile(file, "utf8")
	const relativePath = relative(scanRoot, file)

	for (const importName of heavyImports) {
		const occurrences = countOccurrences(source, importName)
		if (occurrences === 0) continue

		const result = results.get(importName)
		result.importSites += occurrences
		result.files.set(relativePath, occurrences)
		if (isHotPath(relativePath)) {
			result.hotPathFiles.set(relativePath, occurrences)
		}
	}
}

console.log("HEAVY_IMPORT_REPORT")
for (const importName of heavyImports) {
	const result = results.get(importName)
	const representativeFiles = [...result.files.keys()].slice(0, 12)
	const hotPathFiles = [...result.hotPathFiles.keys()].slice(0, 12)
	const packageSize = packageSizeByImport.get(importName)

	console.log(`\n${importName}`)
	console.log(`  files: ${result.files.size}`)
	console.log(`  importSites: ${result.importSites}`)
	console.log(`  nodeModulesEntryBytes: ${packageSize ?? "unavailable"}`)
	console.log("  representativeFiles:")
	for (const file of representativeFiles) {
		console.log(`    - ${file}`)
	}
	console.log("  hotPathFiles:")
	for (const file of hotPathFiles) {
		console.log(`    - ${file}`)
	}
}
