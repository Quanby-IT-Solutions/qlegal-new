/**
 * T-008 QA blocker: opening a team-thread attachment (`GET /v1/files/:id`, plain and
 * `?variant=signed`) goes through `FileObjectTenancyGuard`. Whoever may see the team thread now
 * (the firm sub_org_admin customer, current team staff) gets 200; an admin, a demoted staff
 * participant, a non-participant of a direct thread, and an attachment never posted keep the 403.
 *
 * Every attachment is uploaded with `uploadDmAttachment` and posted with `sendMessage`, so this
 * also runs the send-time ownership check and the team-thread pair-gate fix (maxwell, who has a
 * client profile as in QA's repro, posting to a firm sub_org_admin customer). Real guard, services
 * and controller against a disposable loopback `*_test` database (QA_PG_URL); storage is faked.
 */
import { randomBytes } from "node:crypto"
import { Client } from "pg"

import type { DmAttachmentFixture } from "./dm-attachment.integration-fixture"

const qaUrl = process.env.QA_PG_URL
const originalDatabaseUrl = process.env.DATABASE_URL
// Before anything imports the db client (see staff-file-name-leak.integration.spec.ts).
if (qaUrl) process.env.DATABASE_URL = qaUrl
jest.setTimeout(240_000)
const suite = qaUrl ? describe : describe.skip

function assertLocalTestUrl(url: string) {
	const parsed = new URL(url)
	if (!["127.0.0.1", "localhost", "[::1]"].includes(parsed.hostname)) {
		throw new Error(`Refusing non-local database host ${parsed.hostname}`)
	}
	if (!/^\/[A-Za-z0-9_]+_test$/.test(parsed.pathname)) {
		throw new Error(`Refusing database ${parsed.pathname}`)
	}
}

suite("T-008 team-thread attachment open through FileObjectTenancyGuard", () => {
	let pg: Client
	let fx: DmAttachmentFixture
	let teamFile: string
	let customerFile: string
	let directFile: string
	let looseFile: string

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = randomBytes(24).toString("hex")
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
		const { setupDmAttachmentFixture } = await import("./dm-attachment.integration-fixture")
		fx = await setupDmAttachmentFixture(pg, `t008o${Date.now().toString(36)}`)
		const { U, TEAM, DIRECT } = fx
		// QA repro: maxwell (owner) posts into the firm customer's team thread.
		teamFile = await fx.upload(U.ops, TEAM)
		await fx.post(U.ops, TEAM, teamFile)
		customerFile = await fx.upload(U.soa, TEAM)
		await fx.post(U.soa, TEAM, customerFile)
		directFile = await fx.upload(U.ops, DIRECT)
		await fx.post(U.ops, DIRECT, directFile)
		looseFile = await fx.upload(U.ops, TEAM)
	})

	afterAll(async () => {
		if (!qaUrl) return
		await fx?.wipe()
		await pg.end()
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
		process.env.DATABASE_URL = originalDatabaseUrl
	})

	it("lets maxwell (with a client profile) post an attachment to a firm customer's team thread", async () => {
		const { rows } = await pg.query<{ sender_user_id: string }>(
			`select sender_user_id from dm_messages where conversation_id=$1 and file_url like $2`,
			[fx.TEAM, `%/v1/files/${teamFile}`]
		)
		expect(rows).toEqual([{ sender_user_id: fx.U.ops }])
		// …and read the thread, which the same pair rule used to refuse.
		await expect(fx.messages.getMessages(fx.U.ops, fx.TEAM)).resolves.toBeDefined()
	})

	it.each([
		["firm sub_org_admin customer", "soa"],
		["super_admin team-side participant", "sa1"],
		["another current super_admin", "sa2"],
		["Operations Admin (uploader)", "ops"],
	] as const)(
		"opens a team-thread attachment for the %s (plain and ?variant=signed)",
		async (_l, who) => {
			const userId = fx.U[who]
			expect(await fx.open(userId, teamFile)).toEqual({ status: 200, body: "stream" })
			expect((await fx.open(userId, teamFile, "signed")).status).toBe(200)
		}
	)

	it("opens the customer's own team-thread upload for team staff", async () => {
		expect((await fx.open(fx.U.sa2, customerFile)).status).toBe(200)
		expect((await fx.open(fx.U.ops, customerFile)).status).toBe(200)
	})

	it("still streams (no signed URL or key) to the firm customer", async () => {
		expect(await fx.open(fx.U.soa, teamFile, "signed")).toEqual({
			status: 200,
			body: { url: null },
		})
	})

	it("refuses an admin (not team staff)", async () => {
		expect(await fx.open(fx.U.adm, teamFile)).toEqual({
			status: 403,
			body: "Sub-organization access denied",
		})
		expect((await fx.open(fx.U.adm, teamFile, "signed")).status).toBe(403)
	})

	it("refuses the team-side participant once demoted", async () => {
		await pg.query(`update users set platform_role='none' where id=$1`, [fx.U.sa1])
		try {
			expect((await fx.open(fx.U.sa1, teamFile)).status).toBe(403)
			expect((await fx.open(fx.U.sa1, teamFile, "signed")).status).toBe(403)
		} finally {
			await pg.query(`update users set platform_role='super_admin' where id=$1`, [fx.U.sa1])
		}
	})

	it("doesn't loosen anything else: direct-thread outsiders and unposted files stay 403", async () => {
		// A direct-thread attachment: its participant opens it, an outsider (even a super admin or
		// another firm admin) does not.
		expect((await fx.open(fx.U.cli, directFile)).status).toBe(200)
		expect((await fx.open(fx.U.soa2, directFile)).status).toBe(403)
		expect((await fx.open(fx.U.sa2, directFile)).status).toBe(403)
		// An upload never posted to any thread.
		expect((await fx.open(fx.U.soa, looseFile)).status).toBe(403)
		expect((await fx.open(fx.U.sa2, looseFile)).status).toBe(403)
		// The team customer of one thread can't open another thread's file.
		expect((await fx.open(fx.U.soa, directFile)).status).toBe(403)
	})
})
