import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { describe, expect, it } from "vitest"

const sonnerSource = readFileSync(resolve(import.meta.dirname, "sonner.tsx"), "utf8")

describe("sonner compile boundary", () => {
	it("does not pull Hugeicons into the root toaster", () => {
		expect(sonnerSource).not.toContain("@hugeicons/core-free-icons")
		expect(sonnerSource).not.toContain("@hugeicons/react")
	})
})
