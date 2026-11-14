import { readFileSync } from "node:fs"
import { join } from "node:path"

import { claimRmsHandoffForReview, RMS_HANDOFF_ALREADY_USED_CODE } from "./rms-handoff"

jest.mock("@/common/database/database.client", () => ({ db: {} }))
jest.mock("@/modules/v1/external-api/lib/integration-api-key", () => ({
	hashPartnerSecret: (token: string) => `hash:${token}`,
}))

/**
 * A faithful mocked transaction, not a real Postgres. It models the two things the claim relies on:
 * an UPDATE row-locks the handoff until the transaction ends, and a waiting UPDATE re-evaluates
 * `review_request_id IS NULL` against the committed value once it gets the lock (READ COMMITTED).
 * Writes are buffered and dropped on rollback. The real-database behavior was checked separately
 * with two psql sessions; see the commit message.
 */
class FakeDb {
	committed = {
		handoffReviewId: null as string | null,
		reviews: [] as string[],
		files: [] as string[],
	}
	private lockTail: Promise<void> = Promise.resolve()

	async transaction<T>(fn: (tx: FakeTx) => Promise<T>): Promise<T> {
		const tx = new FakeTx(this)
		try {
			const result = await fn(tx)
			tx.commit()
			return result
		} catch (error) {
			tx.rollback()
			throw error
		}
	}

	/** Wait for the row lock; resolves with a release function. */
	async lockHandoff(): Promise<() => void> {
		let release!: () => void
		const previous = this.lockTail
		this.lockTail = new Promise<void>(resolve => (release = resolve))
		await previous
		return release
	}
}

class FakeTx {
	pending = {
		handoffReviewId: undefined as string | undefined,
		reviews: [] as string[],
		files: [] as string[],
	}
	private release: (() => void) | null = null

	constructor(private readonly db: FakeDb) {}

	insertReview(id: string) {
		this.pending.reviews.push(id)
	}
	insertFile(id: string) {
		this.pending.files.push(id)
	}

	update() {
		let values: { reviewRequestId: string } | undefined
		const chain = {
			set: (v: { reviewRequestId: string }) => {
				values = v
				return chain
			},
			where: () => chain,
			returning: async () => {
				this.release = await this.db.lockHandoff()
				if (this.db.committed.handoffReviewId !== null) return []
				this.pending.handoffReviewId = values!.reviewRequestId
				return [{ id: "handoff-1" }]
			},
		}
		return chain
	}

	commit() {
		const c = this.db.committed
		if (this.pending.handoffReviewId) c.handoffReviewId = this.pending.handoffReviewId
		c.reviews.push(...this.pending.reviews)
		c.files.push(...this.pending.files)
		this.release?.()
	}
	rollback() {
		this.release?.()
	}
}

const tick = () => new Promise(resolve => setImmediate(resolve))

async function create(db: FakeDb, reviewId: string) {
	return db.transaction(async tx => {
		tx.insertReview(reviewId)
		await tick() // let the other create run up to the same point
		tx.insertFile(`file-for-${reviewId}`)
		await claimRmsHandoffForReview(tx as never, {
			handoffId: "handoff-1",
			userId: "user-1",
			reviewRequestId: reviewId,
			fileObjectIds: ["file-1"],
			now: new Date(),
		})
		await tick()
		return reviewId
	})
}

describe("claimRmsHandoffForReview", () => {
	it("two overlapping creates with one token leave one review and one binding; the other rolls back", async () => {
		const db = new FakeDb()
		const results = await Promise.allSettled([create(db, "review-a"), create(db, "review-b")])

		const fulfilled = results.filter(r => r.status === "fulfilled")
		const rejected = results.filter(r => r.status === "rejected") as PromiseRejectedResult[]
		expect(fulfilled).toHaveLength(1)
		expect(rejected).toHaveLength(1)
		expect(rejected[0]!.reason).toMatchObject({
			code: "CONFLICT",
			data: { code: RMS_HANDOFF_ALREADY_USED_CODE },
		})

		const winner = (fulfilled[0] as PromiseFulfilledResult<string>).value
		expect(db.committed.reviews).toEqual([winner])
		expect(db.committed.files).toEqual([`file-for-${winner}`])
		expect(db.committed.handoffReviewId).toBe(winner)
	})

	it("rejects a sequential reuse of an already bound handoff and writes nothing", async () => {
		const db = new FakeDb()
		await create(db, "review-a")
		await expect(create(db, "review-b")).rejects.toMatchObject({
			data: { code: "RMS_HANDOFF_ALREADY_USED" },
		})
		expect(db.committed.reviews).toEqual(["review-a"])
		expect(db.committed.handoffReviewId).toBe("review-a")
	})
})

describe("create claims the validated RMS handoff in its transaction (source contract)", () => {
	const source = readFileSync(
		join(__dirname, "../../document-review-requests/document-review-requests.service.ts"),
		"utf8"
	)

	it("claims with the server-set handoff id, inside create's transaction, before it commits", () => {
		const create = source.slice(
			source.indexOf("	async create("),
			source.indexOf("	async createOnBehalfOfClient(")
		)
		const tx = create.slice(
			create.indexOf("db.transaction("),
			create.indexOf("return { row: inserted, created: true }")
		)
		expect(tx).toContain("if (options?.rmsHandoffId) {")
		expect(tx).toContain("await claimRmsHandoffForReview(tx, {")
		expect(tx).toContain("handoffId: options.rmsHandoffId,")
		expect(tx).toContain("reviewRequestId: inserted.id,")
	})
})
