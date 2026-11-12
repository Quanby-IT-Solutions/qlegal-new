import { copyFileSync, readFileSync } from "node:fs"
import { createRequire } from "node:module"
import path from "node:path"

const REQUIRED_VERSION = "5.4.296"
const webRoot = path.resolve(import.meta.dirname, "..")
const signingUiPackage = path.resolve(webRoot, "../../packages/signing-ui/package.json")
const requireFromSigningUi = createRequire(signingUiPackage)
const pdfPackagePath = requireFromSigningUi.resolve("pdfjs-dist/package.json")
const version = JSON.parse(readFileSync(pdfPackagePath, "utf8")).version

if (version !== REQUIRED_VERSION) {
	console.error(
		`Expected @repo/signing-ui pdfjs-dist ${REQUIRED_VERSION}, found ${version} at ${pdfPackagePath}`
	)
	process.exit(1)
}

const workerPath = requireFromSigningUi.resolve("pdfjs-dist/build/pdf.worker.min.mjs")
const workerDestination = path.join(webRoot, "public", "pdf.worker-5.4.296.min.mjs")
copyFileSync(workerPath, workerDestination)
const pdfPath = requireFromSigningUi.resolve("pdfjs-dist/build/pdf.min.mjs")
const pdfDestination = path.join(webRoot, "public", "pdfjs-5.4.296.min.mjs")
copyFileSync(pdfPath, pdfDestination)
console.log(`Synced pdf.js ${version} worker to public/pdf.worker-5.4.296.min.mjs`)
console.log(`Synced pdf.js ${version} library to public/pdfjs-5.4.296.min.mjs`)
