import { db } from "@/common/database/database.client"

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

const dbMock = db as unknown as { select: jest.Mock }

function sqlParts(node: unknown) {
	const found = { text: "", columns: [] as string[], strings: [] as string[] }
	const seen = new WeakSet<object>()
	const visit = (current: unknown) => {
		if (Array.isArray(current)) {
			for (const item of current) visit(item)
			return
		}
		if (!current || typeof current !== "object" || seen.has(current)) return
		seen.add(current)
		const part = current as {
			value?: unknown
			name?: unknown
			columnType?: unknown
			encoder?: unknown
			queryChunks?: unknown[]
		}
		if (part.encoder && typeof part.value === "string") {
			found.strings.push(part.value)
			return
		}
		if (Array.isArray(part.value) && !part.queryChunks) {
			found.text += part.value.join("")
		}
		if (typeof part.name === "string" && part.columnType) {
			found.columns.push(part.name)
			found.text += part.name
		}
		if (!Array.isArray(part.queryChunks)) return
		for (const chunk of part.queryChunks) visit(chunk)
	}
	visit(node)
	return found
}

describe("sessionPlaceByEmail", () => {
	it("uses only the newest allowed session_location_verify row for that appointment and signer", async () => {
		const wheres: unknown[] = []
		const userChain = {
			from: jest.fn(),
			where: jest.fn((clause: unknown) => {
				wheres.push(clause)
				return Promise.resolve([{ id: "user-ada", email: "ada@example.com" }])
			}),
		}
		userChain.from.mockReturnValue(userChain)
		const orderBy = jest.fn().mockResolvedValue([
			{
				actorUserId: "user-ada",
				payload: {
					allowed: false,
					details: { formattedAddress: "Refused Street" },
					clientIp: "1.1.1.1",
				},
			},
			{
				actorUserId: "user-ada",
				payload: {
					allowed: true,
					details: { formattedAddress: "Newest Allowed Place" },
					clientIp: "203.0.113.8",
				},
			},
			{
				actorUserId: "user-ada",
				payload: {
					allowed: true,
					details: { formattedAddress: "Older Allowed Place" },
					clientIp: "203.0.113.9",
				},
			},
			{
				actorUserId: "someone-else",
				payload: { allowed: true, details: { formattedAddress: "Other signer" } },
			},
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
				sessionPlaceByEmail: (
					appointmentId: string,
					people: Array<{ email: string }>
				) => Promise<Map<string, string>>
			}
		).sessionPlaceByEmail("apt-1", [{ email: "Ada@Example.com" }])

		expect(places.get("ada@example.com")).toBe(
			"Session location check: Newest Allowed Place · 203.0.113.8"
		)
		expect([...places.values()].join(" ")).not.toContain("Refused Street")
		expect([...places.values()].join(" ")).not.toContain("Older Allowed Place")
		expect([...places.values()].join(" ")).not.toContain("Other signer")

		const audit = sqlParts(wheres[1])
		expect(audit.strings).toContain("session_location_verify")
		expect(audit.strings).toContain("apt-1")
		expect(audit.strings).toContain("user-ada")
		expect(audit.columns).not.toContain("ip_address")
		expect(audit.text).not.toContain("ip_address")
		expect(audit.strings).not.toContain("document_opened")
		expect(audit.strings).not.toContain("apt-other")
	})
})
