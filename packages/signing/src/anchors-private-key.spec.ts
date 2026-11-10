/**
 * The anchors directory is public trust material. A private key or a .p12
 * committed beside a manifest fails this test.
 */

import { readdirSync, readFileSync, statSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

import { signingPackageRoot } from "./anchor-bundle.js"

const PRIVATE_KEY = /BEGIN (?:RSA |ENCRYPTED )?PRIVATE KEY/

describe("packages/signing/anchors", () => {
	it("contains no private-key PEM and no .p12", () => {
		const root = join(signingPackageRoot(), "anchors")
		const offenders: string[] = []
		walk(root, file => {
			if (file.endsWith(".p12")) offenders.push(file)
			const text = readFileSync(file, "utf8")
			if (PRIVATE_KEY.test(text)) offenders.push(file)
		})
		expect(offenders).toEqual([])
	})
})

function walk(directory: string, visit: (file: string) => void): void {
	for (const entry of readdirSync(directory)) {
		const path = join(directory, entry)
		if (statSync(path).isDirectory()) {
			walk(path, visit)
			continue
		}
		visit(path)
	}
}
