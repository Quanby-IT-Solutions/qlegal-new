/// <reference types="node" />
import assert from "node:assert/strict"
import { after, before, describe, it } from "node:test"
import { drizzle } from "drizzle-orm/node-postgres"
import { Client } from "pg"

import { findForeignFirmMembership } from "../src/staff-firm-membership.ts"
import { assertDisposableDatabaseUrl } from "./assert-disposable-database.ts"

/**
 * T-014 H1 / L-b: which client/ENP firm memberships are foreign to the tree a staff account
 * administers. Tree: R (owned by the admin) > C; X > X1 > (new org), X > S (sibling).
 * Every case runs in a rolled-back transaction, only against a disposable local DB:
 *   T014_TRIGGER_DATABASE_URL=postgres://postgres:@localhost:5432/qlegal_t014_test \
 *     node --import tsx --test scripts/t014-foreign-firm-membership.test.ts
 */
const url = process.env.T014_TRIGGER_DATABASE_URL

describe("findForeignFirmMembership", { skip: !url && "T014_TRIGGER_DATABASE_URL not set" }, () => {
	let client: Client
	const db = () => drizzle({ client })

	before(async () => {
		assertDisposableDatabaseUrl(url)
		client = new Client({ connectionString: url })
		await client.connect()
	})

	after(async () => {
		await client?.end()
	})

	async function scenario(
		membership: { kind: "client" | "enp" | "legacy-enp"; firm: string },
		input: { treeRootIds?: string[]; ancestorsOfIds?: string[] }
	) {
		await client.query("BEGIN")
		try {
			await client.query(
				`insert into users (id, name, email, platform_role) values
					('t14f-admin', 'A', 't14f-admin@t014.test', 'none'),
					('t14f-other', 'O', 't14f-other@t014.test', 'none')`
			)
			await client.query(
				`insert into sub_orgs (id, owner_id, name, kind, parent_id, path, deleted_at) values
					('t14f-r', 't14f-admin', 'R', 'firm', null, '/t14f-r', null),
					('t14f-c', 't14f-other', 'C', 'firm', 't14f-r', '/t14f-r/t14f-c', null),
					('t14f-x', 't14f-other', 'X', 'firm', null, '/t14f-x', null),
					('t14f-x1', 't14f-other', 'X1', 'firm', 't14f-x', '/t14f-x/t14f-x1', null),
					('t14f-s', 't14f-other', 'S', 'firm', 't14f-x', '/t14f-x/t14f-s', null),
					('t14f-gone', 't14f-other', 'G', 'firm', null, '/t14f-gone', now()),
					('t14f-p', 't14f-admin', 'P', 'personal', null, '/t14f-p', null)`
			)
			if (membership.kind === "client") {
				await client.query(
					`insert into client_profiles (user_id, firm_sub_org_id, first_name, last_name) values ('t14f-admin', $1, 'A', 'A')`,
					[membership.firm]
				)
			} else {
				const legacy = membership.kind === "legacy-enp"
				await client.query(
					`insert into enp_profiles (user_id, sub_org_id, firm_sub_org_id, first_name, last_name) values ('t14f-admin', $1, $2, 'A', 'A')`,
					[legacy ? membership.firm : "t14f-p", legacy ? null : membership.firm]
				)
			}
			return await findForeignFirmMembership(db(), { userId: "t14f-admin", ...input })
		} finally {
			await client.query("ROLLBACK")
		}
	}

	it("own tree (owned org and its descendants) is not foreign", async () => {
		assert.equal(await scenario({ kind: "client", firm: "t14f-r" }, {}), null)
		assert.equal(await scenario({ kind: "enp", firm: "t14f-c" }, {}), null)
	})

	it("an unrelated firm is foreign for client, ENP and legacy ENP memberships", async () => {
		assert.deepEqual(await scenario({ kind: "client", firm: "t14f-x" }, {}), {
			membership: "client",
			subOrgId: "t14f-x",
		})
		assert.deepEqual(await scenario({ kind: "enp", firm: "t14f-x" }, {}), {
			membership: "enp",
			subOrgId: "t14f-x",
		})
		assert.deepEqual(await scenario({ kind: "legacy-enp", firm: "t14f-x" }, {}), {
			membership: "enp",
			subOrgId: "t14f-x",
		})
	})

	it("L-b: the invited org's ancestors are not foreign; its siblings are", async () => {
		assert.equal(
			await scenario({ kind: "client", firm: "t14f-x" }, { treeRootIds: ["t14f-x1"] }),
			null
		)
		assert.deepEqual(
			await scenario({ kind: "enp", firm: "t14f-s" }, { treeRootIds: ["t14f-x1"] }),
			{
				membership: "enp",
				subOrgId: "t14f-s",
			}
		)
	})

	it("L-b: a new org under X1 (ancestorsOfIds) allows X1 and X, not the sibling S", async () => {
		for (const firm of ["t14f-x1", "t14f-x"]) {
			assert.equal(await scenario({ kind: "client", firm }, { ancestorsOfIds: ["t14f-x1"] }), null)
		}
		assert.deepEqual(
			await scenario({ kind: "client", firm: "t14f-s" }, { ancestorsOfIds: ["t14f-x1"] }),
			{ membership: "client", subOrgId: "t14f-s" }
		)
	})

	it("deleted firms never count", async () => {
		assert.equal(await scenario({ kind: "client", firm: "t14f-gone" }, {}), null)
	})
})
