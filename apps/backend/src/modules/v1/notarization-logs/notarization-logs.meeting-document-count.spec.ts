import { readFileSync } from "node:fs"
import { join } from "node:path"

import { NotarizationLogsService } from "./notarization-logs.service"

const results: unknown[][] = []

jest.mock("@/common/database/database.client", () => {
	const chain = (): unknown => {
		const builder: Record<string, unknown> = {}
		for (const method of [
			"from",
			"innerJoin",
			"leftJoin",
			"where",
			"groupBy",
			"orderBy",
			"limit",
			"offset",
		]) {
			builder[method] = () => builder
		}
		builder.then = (resolve: (value: unknown) => unknown) => resolve(results.shift() ?? [])
		return builder
	}
	return { db: { select: () => chain() } }
})

describe("NotarizationLogsService meeting document counts", () => {
	const serviceSource = readFileSync(join(__dirname, "notarization-logs.service.ts"), "utf8")

	beforeEach(() => {
		results.length = 0
	})

	it("loads meeting document counts for page appointments and attaches them on list rows", () => {
		expect(serviceSource).toContain("loadMeetingDocumentCountsByAppointment")
		expect(serviceSource).toContain("meetingDocumentCount")
		expect(serviceSource).toMatch(
			/meetingDocumentCount:\s*row\.appointmentId\s*\?\s*\(meetingDocumentCountByAppointment\.get\(row\.appointmentId\)\s*\?\?\s*1\)\s*:\s*1/
		)
	})

	it("counts all registry acts that share an appointment id", async () => {
		results.push([
			{ appointmentId: "apt-shared", n: 2 },
			{ appointmentId: "apt-solo", n: 1 },
		])

		const svc = new NotarizationLogsService()
		const counts = await (
			svc as unknown as {
				loadMeetingDocumentCountsByAppointment: (
					ids: string[]
				) => Promise<Map<string, number>>
			}
		).loadMeetingDocumentCountsByAppointment(["apt-shared", "apt-solo"])

		expect(counts.get("apt-shared")).toBe(2)
		expect(counts.get("apt-solo")).toBe(1)
		expect(counts.has("missing")).toBe(false)
	})

	it("returns an empty map when the page has no linked appointments", async () => {
		const svc = new NotarizationLogsService()
		const counts = await (
			svc as unknown as {
				loadMeetingDocumentCountsByAppointment: (
					ids: string[]
				) => Promise<Map<string, number>>
			}
		).loadMeetingDocumentCountsByAppointment([])

		expect(counts.size).toBe(0)
		expect(results).toHaveLength(0)
	})
})
