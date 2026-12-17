import {
	appointmentUploaderIsRequesterOnly,
	reviewFileSigningDetailsForAppointmentFile,
} from "./review-file-signing-mode"

type Row = Record<string, unknown>

const state: {
	parents: Record<string, string | null>
	reviews: Array<{ approvedAppointmentId: string; files: Row[] }>
} = { parents: {}, reviews: [] }

function collectStrings(node: unknown, out: string[] = [], seen = new Set<unknown>()): string[] {
	if (typeof node === "string") {
		out.push(node)
		return out
	}
	if (!node || typeof node !== "object" || seen.has(node)) return out
	seen.add(node)
	if (Array.isArray(node)) {
		for (const item of node) collectStrings(item, out, seen)
		return out
	}
	for (const value of Object.values(node as Record<string, unknown>)) {
		collectStrings(value, out, seen)
	}
	return out
}

jest.mock("@repo/db/schema", () => ({
	appointments: { __table: "appointments", id: "appointments.id", parentAppointmentId: "p" },
	documentReviewRequestFiles: {
		__table: "files",
		fileObjectId: "f",
		clientSigningDetails: "d",
		reviewRequestId: "r",
		removedAt: "removed",
	},
	documentReviewRequests: { __table: "reviews", id: "reviews.id", approvedAppointmentId: "a" },
	fileObjects: { __table: "objects", id: "o", sha256: "s" },
}))

jest.mock("@/modules/v1/document-review-requests/lib/active-review-file", () => ({
	activeReviewFileSql: () => ({ active: true }),
}))

jest.mock("@/common/database/database.client", () => {
	const chain = () => {
		let table = ""
		let condition: unknown = null
		const rows = () => {
			const ids = collectStrings(condition)
			if (table === "appointments") {
				const id = ids.find(value => value in state.parents)
				return id ? [{ parentAppointmentId: state.parents[id] }] : []
			}
			if (table === "files") {
				return state.reviews
					.filter(review => ids.includes(review.approvedAppointmentId))
					.flatMap(review => review.files)
			}
			return []
		}
		const builder: Record<string, unknown> = {
			from: (t: { __table: string }) => {
				table = t.__table
				return builder
			},
			innerJoin: () => builder,
			where: (c: unknown) => {
				condition = c
				return builder
			},
			limit: () => Promise.resolve(rows()),
			then: (resolve: (v: Row[]) => unknown, reject: (e: unknown) => unknown) =>
				Promise.resolve(rows()).then(resolve, reject),
		}
		return builder
	}
	return { db: { select: () => chain() } }
})

const requesterOnly = { parties: [{ partyIndex: 0, name: "Uploader", requesterOnly: true }] }
const signing = { parties: [{ partyIndex: 0, name: "Uploader" }] }

describe("requester-only lookups in split REN child meetings", () => {
	beforeEach(() => {
		state.parents = { parent_1: null, child_1: "parent_1", child_guest: "parent_1", solo: null }
		state.reviews = [
			{
				approvedAppointmentId: "parent_1",
				files: [{ fileObjectId: "file_a", clientSigningDetails: requesterOnly }],
			},
		]
	})

	it("treats the uploader as requester-only on the parent booking", async () => {
		expect(await appointmentUploaderIsRequesterOnly("parent_1")).toBe(true)
	})

	it("resolves a split child meeting to its parent booking", async () => {
		expect(await appointmentUploaderIsRequesterOnly("child_1")).toBe(true)
		expect(await appointmentUploaderIsRequesterOnly("child_guest")).toBe(true)
	})

	it("finds the child meeting's review file details through the parent", async () => {
		expect(await reviewFileSigningDetailsForAppointmentFile("child_1", "file_a")).toEqual(
			requesterOnly
		)
	})

	it("stays false for a meeting with no linked upload", async () => {
		expect(await appointmentUploaderIsRequesterOnly("solo")).toBe(false)
		expect(await reviewFileSigningDetailsForAppointmentFile("solo", "file_a")).toBeNull()
	})

	it("keeps a mixed upload as signing", async () => {
		state.reviews[0]!.files.push({ fileObjectId: "file_b", clientSigningDetails: signing })
		expect(await appointmentUploaderIsRequesterOnly("child_1")).toBe(false)
	})
})
