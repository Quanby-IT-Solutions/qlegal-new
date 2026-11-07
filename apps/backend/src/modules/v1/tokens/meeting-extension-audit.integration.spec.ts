/**
 * Service-level audit atomicity against a disposable loopback *_test database.
 * Skips unless QA_PG_URL is set (the QUA-386 harness database). Billeroo is not called.
 */
import { Client } from "pg"

const qaUrl = process.env.QA_PG_URL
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

suite("meeting extension audit atomicity", () => {
	let pg: Client
	let svc: {
		createClientExtensionRequest: (input: {
			appointmentId: string
			actorUserId: string
			idempotencyKey: string
		}) => Promise<unknown>
		rejectClientExtensionRequest: (input: {
			appointmentId: string
			actorUserId: string
		}) => Promise<unknown>
		closePendingClientExtensionRequests: (
			appointmentId: string,
			closedByUserId: string
		) => Promise<void>
	}

	beforeAll(async () => {
		if (!qaUrl) return
		assertLocalTestUrl(qaUrl)
		process.env.DATABASE_URL = qaUrl
		process.env.NODE_ENV = "test"
		process.env.CORS_ORIGINS = "http://localhost"
		process.env.BETTER_AUTH_SECRET = "placeholder-not-a-secret-qua386-reproducer-000"
		process.env.BETTER_AUTH_TRUSTED_ORIGINS = "http://localhost"
		process.env.TZ = "UTC"
		const { TokensService } = await import("./tokens.service")
		svc = new TokensService(
			{ isTestMode: () => true } as never,
			{ isConfigured: () => false } as never,
			new Proxy({}, { get: () => () => undefined }) as never,
			{} as never
		)
		pg = new Client({ connectionString: qaUrl })
		await pg.connect()
	})

	afterAll(async () => {
		await pg?.query("DROP TRIGGER IF EXISTS qa_fail_extension_event ON meeting_extension_events")
		await pg?.query("DROP FUNCTION IF EXISTS qa_fail_extension_event()")
		await pg?.end()
		if (!qaUrl) return
		const { getDBPool } = require("@repo/db/client") as {
			getDBPool: (url: string) => { end: () => Promise<void> }
		}
		await getDBPool(qaUrl)
			.end()
			.catch(() => undefined)
	})

	async function seedPending(label: string) {
		const id = `aud${Date.now()}${label}`
		const clientId = `${id}c`
		const enpId = `${id}e`
		for (const userId of [clientId, enpId]) {
			await pg.query(`insert into users(id,name,email) values($1,$1,$1||'@qa.local')`, [userId])
		}
		const org = `${id}org`
		await pg.query(`insert into sub_orgs(id,owner_id,name,kind) values($1,$2,'qa','personal')`, [
			org,
			enpId,
		])
		await pg.query(
			`insert into client_profiles(user_id,first_name,last_name,sub_org_id) values($1,'E','N',$2)`,
			[enpId, org]
		)
		const appt = `${id}a`
		await pg.query(
			`insert into appointments(id,client_user_id,enp_user_id,title,scheduled_at,notarization_type,session_mode,status,workspace_sub_org_id,duration_minutes) values($1,$2,$3,'qa',now(),'acknowledgment','remote','in_session',$4,30)`,
			[appt, clientId, enpId, org]
		)
		const room = `${id}r`
		await pg.query(
			`insert into session_rooms(id,appointment_id,livekit_room_name,meeting_ends_at,time_blocks_charged) values($1,$2,$1,now() + interval '60 seconds',0)`,
			[room, appt]
		)
		const fileId = `${id}f`
		await pg.query(
			`insert into file_objects(id,sub_org_id,owner_user_id,bucket,s3_key,mime,size_bytes,sha256,purpose) values($1,$2,$3,'b',$1,'application/pdf',1,'x','appointment_attachment')`,
			[fileId, org, clientId]
		)
		await pg.query(
			`insert into appointment_documents(appointment_id,file_object_id,fee_php) values($1,$2,500)`,
			[appt, fileId]
		)
		await pg.query(
			`insert into meeting_signature_requests(appointment_id,document_file_object_id,signer_user_id,signer_role,status) values($1,$2,$3,'principal','pending'),($1,$2,$4,'notary','pending')`,
			[appt, fileId, clientId, enpId]
		)
		await svc.createClientExtensionRequest({
			appointmentId: appt,
			actorUserId: clientId,
			idempotencyKey: `audit-key-${label}xxxx`,
		})
		return { appt, clientId, enpId }
	}

	async function statusOf(appointmentId: string) {
		const request = await pg.query(
			`select status from meeting_extension_requests where appointment_id=$1`,
			[appointmentId]
		)
		const events = await pg.query(
			`select event_type from meeting_extension_events where appointment_id=$1 order by created_at`,
			[appointmentId]
		)
		return {
			status: request.rows[0]?.status as string,
			events: events.rows.map(row => row.event_type as string),
		}
	}

	async function failEventsOfType(eventType: string) {
		await pg.query(`
			CREATE OR REPLACE FUNCTION qa_fail_extension_event() RETURNS trigger AS $fn$
			BEGIN
				IF NEW.event_type = '${eventType}' THEN
					RAISE EXCEPTION 'injected event failure';
				END IF;
				RETURN NEW;
			END
			$fn$ LANGUAGE plpgsql
		`)
		await pg.query("DROP TRIGGER IF EXISTS qa_fail_extension_event ON meeting_extension_events")
		await pg.query(`
			CREATE TRIGGER qa_fail_extension_event
			BEFORE INSERT ON meeting_extension_events
			FOR EACH ROW EXECUTE FUNCTION qa_fail_extension_event()
		`)
	}

	async function clearFailure() {
		await pg.query("DROP TRIGGER IF EXISTS qa_fail_extension_event ON meeting_extension_events")
		await pg.query("DROP FUNCTION IF EXISTS qa_fail_extension_event()")
	}

	it("rolls back a rejection when the audit insert fails", async () => {
		const seeded = await seedPending("rej")
		await failEventsOfType("rejected")
		await expect(
			svc.rejectClientExtensionRequest({ appointmentId: seeded.appt, actorUserId: seeded.enpId })
		).rejects.toThrow(/injected event failure|Failed query/)
		expect(await statusOf(seeded.appt)).toEqual({ status: "pending", events: ["requested"] })
		await clearFailure()
		await svc.rejectClientExtensionRequest({
			appointmentId: seeded.appt,
			actorUserId: seeded.enpId,
		})
		expect(await statusOf(seeded.appt)).toEqual({
			status: "rejected",
			events: ["requested", "rejected"],
		})
	})

	it("does not close for a stranger, and rolls back an end when the audit insert fails", async () => {
		const seeded = await seedPending("end")
		await expect(
			svc.closePendingClientExtensionRequests(seeded.appt, "not-a-participant")
		).rejects.toThrow(/participant/)
		expect(await statusOf(seeded.appt)).toEqual({ status: "pending", events: ["requested"] })
		await failEventsOfType("session_ended")
		await expect(
			svc.closePendingClientExtensionRequests(seeded.appt, seeded.enpId)
		).rejects.toThrow(/injected event failure|Failed query/)
		expect(await statusOf(seeded.appt)).toEqual({ status: "pending", events: ["requested"] })
		await clearFailure()
		await svc.closePendingClientExtensionRequests(seeded.appt, seeded.enpId)
		expect(await statusOf(seeded.appt)).toEqual({
			status: "session_ended",
			events: ["requested", "session_ended"],
		})
	})
})
