import { db } from "@/common/database/database.client"

import { signingTimeLine } from "./lib/certificate-of-completion"
import { QsignDocumentAccessService } from "./qsign-document-access.service"

jest.mock("@/config/env.config", () => ({
	env: {
		NODE_ENV: "test",
		DATABASE_URL: "postgres://postgres@127.0.0.1:5432/notario_hook_env_test",
	},
	publicAppUrl: () => "http://test.invalid",
}))

jest.mock("@/common/database/database.client", () => ({
	db: { select: jest.fn() },
}))

jest.mock("./lib/qsign-document-access.lookup", () => ({
	...jest.requireActual("./lib/qsign-document-access.lookup"),
	projectIdsForQsignDocumentAccess: jest.fn(async () => ["project-1"]),
}))

const dbMock = db as unknown as { select: jest.Mock }

function stringsIn(node: unknown): Set<string> {
	const found = new Set<string>()
	const seen = new Set<unknown>()
	const walk = (value: unknown) => {
		if (typeof value === "string") {
			found.add(value)
			return
		}
		if (value === null || value === undefined || typeof value !== "object" || seen.has(value))
			return
		seen.add(value)
		if (Array.isArray(value)) {
			for (const item of value) walk(item)
			return
		}
		for (const child of Object.values(value as Record<string, unknown>)) walk(child)
	}
	walk(node)
	return found
}

describe("signingPlaceByEmail", () => {
	it("reads the newest field_signed/completed capture of this ceremony per signer, skipping rows without one", async () => {
		const wheres: unknown[] = []
		const userChain = {
			from: jest.fn(),
			where: jest.fn((clause: unknown) => {
				wheres.push(clause)
				return Promise.resolve([
					{ id: "user-ada", email: "ada@example.com" },
					{ id: "user-bob", email: "bob@example.com" },
				])
			}),
		}
		userChain.from.mockReturnValue(userChain)
		const orderBy = jest.fn().mockResolvedValue([
			// Newest first. Ada's newest row has no capture (pre-QUA-707 client) → skipped.
			{ actorUserId: "user-ada", metadata: { fieldId: "f2", role: "principal" } },
			{
				actorUserId: "user-ada",
				metadata: { fieldId: "f1", clientIp: "203.0.113.8", location: "Legazpi City" },
			},
			{ actorUserId: "user-bob", metadata: { role: "witness", clientIp: "203.0.113.9" } },
		])
		const auditChain = {
			from: jest.fn(),
			where: jest.fn((clause: unknown) => {
				wheres.push(clause)
				return { orderBy }
			}),
		}
		auditChain.from.mockReturnValue(auditChain)
		dbMock.select.mockReturnValueOnce(userChain).mockReturnValueOnce(auditChain)

		const service = new QsignDocumentAccessService({} as never, {} as never)
		const places = await (
			service as unknown as {
				signingPlaceByEmail: (
					access: unknown,
					people: Array<{ email: string }>
				) => Promise<Map<string, string>>
			}
		).signingPlaceByEmail(
			{ appointmentId: null, documentFileObjectId: null, primaryQuicksignProjectId: "project-1" },
			[{ email: "Ada@Example.com" }, { email: "bob@example.com" }]
		)

		expect(places.get("ada@example.com")).toBe("At signing: Legazpi City · 203.0.113.8")
		expect(places.get("bob@example.com")).toBe("At signing: 203.0.113.9")

		const audit = stringsIn(wheres[1])
		expect(audit.has("field_signed")).toBe(true)
		expect(audit.has("completed")).toBe(true)
		expect(audit.has("project-1")).toBe(true)
		expect(audit.has("user-ada")).toBe(true)
		// Lobby and access tables never feed this column.
		expect(audit.has("session_location_verify")).toBe(false)
		expect(audit.has("document_opened")).toBe(false)
	})
})

describe("signingTimeLine", () => {
	it("prints location and IP, either alone, and nothing when both are absent", () => {
		expect(signingTimeLine({ clientIp: "203.0.113.8", location: "Legazpi City" })).toBe(
			"At signing: Legazpi City · 203.0.113.8"
		)
		expect(signingTimeLine({ clientIp: "203.0.113.8" })).toBe("At signing: 203.0.113.8")
		expect(signingTimeLine({ location: "Legazpi City" })).toBe("At signing: Legazpi City")
		expect(signingTimeLine({ role: "principal" })).toBeNull()
		expect(signingTimeLine(null)).toBeNull()
		expect(signingTimeLine([])).toBeNull()
		expect(signingTimeLine({ clientIp: "  ", location: "" })).toBeNull()
	})
})
