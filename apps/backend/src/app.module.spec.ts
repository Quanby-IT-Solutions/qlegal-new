import { readFileSync } from "node:fs"
import { join } from "node:path"

describe("AppModule scheduler wiring", () => {
	it("gates ScheduleModule.forRoot behind SCHEDULER_ENABLED", () => {
		const source = readFileSync(join(__dirname, "app.module.ts"), "utf8")

		expect(source).toContain("SCHEDULER_ENABLED")
		expect(source).toContain("...schedulerImports")
		expect(source).toMatch(/env\.SCHEDULER_ENABLED === "true" \? \[ScheduleModule\.forRoot\(\)\] : \[\]/)
	})
})
