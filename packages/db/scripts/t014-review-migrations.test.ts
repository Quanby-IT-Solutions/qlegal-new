/// <reference types="node" />
import assert from "node:assert/strict"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { after, before, describe, it } from "node:test"
import { Client } from "pg"

import { assertDisposableDatabaseUrl } from "./assert-disposable-database.ts"

/**
 * T-014 review: M2 dedupe is logged, M3 FKs are added NOT VALID then validated, the consent
 * index is per (ENP, target enterprise), and invite `source` is additive. Every case runs inside
 * a transaction that is rolled back. Only against a disposable local DB that has the schema:
 *   T014_TRIGGER_DATABASE_URL=postgres://postgres:@localhost:5432/qlegal_t014_test \
 *     node --import tsx --test scripts/t014-review-migrations.test.ts
 */
const url = process.env.T014_TRIGGER_DATABASE_URL
const dir = join(import.meta.dirname, "../src/migrations")
const statements = (name: string) =>
	readFileSync(join(dir, name, "migration.sql"), "utf8")
		.split("--> statement-breakpoint")
		.map(stmt => stmt.trim())
		.filter(Boolean)

const M2 = "20261125140100_firm_client_invites_admin_revoke"
const M3 = "20261125140200_job_enp_firm_pairing"
const M3_VALIDATE = "20261126090200_job_enp_firm_pairing_validate_fks"
const SOURCE = "20261126090000_firm_client_invites_source"
const CONSENT_INDEX = "20261126090100_enp_transfer_consents_per_target"
const FKS = [
	["appointments", "appointments_enp_firm_sub_org_id_sub_orgs_id_fk"],
	["document_review_requests", "document_review_requests_enp_firm_sub_org_id_sub_orgs_id_fk"],
] as const

describe("T-014 review migrations", { skip: !url && "T014_TRIGGER_DATABASE_URL not set" }, () => {
	let client: Client
	const notices: string[] = []

	before(async () => {
		assertDisposableDatabaseUrl(url)
		client = new Client({ connectionString: url })
		client.on("notice", msg => notices.push(msg.message ?? ""))
		await client.connect()
	})

	after(async () => {
		await client?.end()
	})

	async function inRollback(fn: () => Promise<void>) {
		await client.query("BEGIN")
		try {
			await fn()
		} finally {
			await client.query("ROLLBACK")
		}
	}

	async function run(name: string) {
		for (const stmt of statements(name)) await client.query(stmt)
	}

	it("M2: duplicate pending invites are revoked, logged to audit_events and counted", async () => {
		await inRollback(async () => {
			// As before M2 ran: no partial unique index, duplicates present.
			await client.query(`DROP INDEX IF EXISTS "firm_client_invites_pending_sub_org_email_uidx"`)
			await client.query(
				`insert into users (id, name, email) values ('t14mig-owner', 'Owner', 't14mig-owner@t014.test')`
			)
			await client.query(
				`insert into sub_orgs (id, owner_id, name, kind, path) values ('t14mig-firm', 't14mig-owner', 'F', 'firm', '/t14mig-firm')`
			)
			for (const [id, email, ageMinutes] of [
				["t14mig-a", "Dup@t014.test", 30],
				["t14mig-b", "dup@t014.test", 20],
				["t14mig-c", "dup@t014.test", 10],
				["t14mig-d", "solo@t014.test", 5],
			] as const) {
				await client.query(
					`insert into firm_client_invites (id, sub_org_id, email, token_hash, expires_at, created_at)
					 values ($1, 't14mig-firm', $2, $1, now() + interval '1 day', now() - ($3 || ' minutes')::interval)`,
					[id, email, String(ageMinutes)]
				)
			}
			notices.length = 0
			await run(M2)

			const { rows } = await client.query(
				`select id, revoked_at is not null as revoked from firm_client_invites where sub_org_id = 't14mig-firm' order by id`
			)
			assert.deepEqual(
				rows.map(r => [r.id, r.revoked]),
				[
					["t14mig-a", true],
					["t14mig-b", true],
					["t14mig-c", false],
					["t14mig-d", false],
				]
			)
			const { rows: audit } = await client.query(
				`select target_id, actor_user_id, payload->>'keptInviteId' as kept from audit_events
				 where event_type = 'firm_client_invite_dedupe_revoked' and sub_org_id = 't14mig-firm' order by target_id`
			)
			assert.deepEqual(audit, [
				{ target_id: "t14mig-a", actor_user_id: null, kept: "t14mig-c" },
				{ target_id: "t14mig-b", actor_user_id: null, kept: "t14mig-c" },
			])
			assert.ok(
				notices.some(n => /T-014 M2: revoked \d+ duplicate pending firm_client_invites/.test(n)),
				`expected a dedupe NOTICE, got ${JSON.stringify(notices)}`
			)
			const { rows: idx } = await client.query(
				`select 1 from pg_indexes where indexname = 'firm_client_invites_pending_sub_org_email_uidx'`
			)
			assert.equal(idx.length, 1)
		})
	})

	it("M3: pairing FKs are added NOT VALID, then the follow-up migration validates them", async () => {
		const validated = async () => {
			const { rows } = await client.query(
				`select conname, convalidated from pg_constraint where conname = any($1) order by conname`,
				[FKS.map(([, name]) => name)]
			)
			return rows.map(r => [r.conname, r.convalidated])
		}
		await inRollback(async () => {
			for (const [table, name] of FKS) {
				await client.query(`ALTER TABLE "${table}" DROP CONSTRAINT IF EXISTS "${name}"`)
			}
			await run(M3)
			assert.deepEqual(await validated(), FKS.map(([, name]) => [name, false]).sort())
			await run(M3_VALIDATE)
			assert.deepEqual(await validated(), FKS.map(([, name]) => [name, true]).sort())
		})
		// On a DB that already has valid FKs (older M3), VALIDATE is a no-op.
		await inRollback(async () => {
			await run(M3_VALIDATE)
			assert.deepEqual(await validated(), FKS.map(([, name]) => [name, true]).sort())
		})
	})

	it("consent index is one pending per (ENP, target); invite source is additive and idempotent", async () => {
		await inRollback(async () => {
			await run(CONSENT_INDEX)
			await run(CONSENT_INDEX)
			const { rows } = await client.query(
				`select indexname from pg_indexes where tablename = 'enterprise_enp_transfer_consents'
				 and indexname like '%pending%' order by indexname`
			)
			assert.deepEqual(
				rows.map(r => r.indexname),
				["enterprise_enp_transfer_consents_pending_enp_target_uidx"]
			)
			await run(SOURCE)
			await run(SOURCE)
			const { rows: cols } = await client.query(
				`select is_nullable from information_schema.columns where table_name = 'firm_client_invites' and column_name = 'source'`
			)
			assert.deepEqual(cols, [{ is_nullable: "YES" }])
		})
	})
})
