import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	assertOperatorTargetAllowed,
	OPERATOR_TARGET_CONFIRMATION_ENV,
} from "./operator-target-guard.ts"

const qlegalMtUrl = "postgres://qlegal-mt-secret@example.com:5432/qlegal_mt"
const notarioMtUrl = "postgres://notario-mt-secret@example.com:5432/notario_mt"
const mergedUrl = "postgres://merged-secret@example.com:5432/merged"
const sourceQlegalUrl = "postgres://source-qlegal-secret@example.com:5432/source_qlegal"
const sourceNotarioUrl = "postgres://source-notario-secret@example.com:5432/source_notario"

function baseEnv(): NodeJS.ProcessEnv {
	return {
		QLEGAL_MT_DATABASE_URL: qlegalMtUrl,
		NOTARIO_MT_DATABASE_URL: notarioMtUrl,
		QLEGAL_MERGED_DATABASE_URL: mergedUrl,
		SOURCE_QLEGAL_DB_URL: sourceQlegalUrl,
		SOURCE_NOTARIO_DB_URL: sourceNotarioUrl,
	}
}

function assertDoesNotLeakUrl(action: () => void, secretUrl: string): void {
	assert.throws(
		action,
		error => {
			assert.ok(error instanceof Error)
			assert.equal(error.message.includes(secretUrl), false)
			return true
		}
	)
}

describe("assertOperatorTargetAllowed", () => {
	it("allows QLegal MT branch only when DATABASE_URL matches QLEGAL_MT_DATABASE_URL", () => {
		assert.doesNotThrow(() =>
			assertOperatorTargetAllowed({
				branch: "mt/qlegal-schema-foundation",
				databaseUrl: qlegalMtUrl,
				env: baseEnv(),
			})
		)

		assert.throws(
			() =>
				assertOperatorTargetAllowed({
					branch: "mt/qlegal-schema-foundation",
					databaseUrl: notarioMtUrl,
					env: baseEnv(),
				}),
			/QLEGAL_MT_DATABASE_URL/
		)
	})

	it("allows Notario MT branch only when DATABASE_URL matches NOTARIO_MT_DATABASE_URL", () => {
		assert.doesNotThrow(() =>
			assertOperatorTargetAllowed({
				branch: "mt/notario-schema-foundation",
				databaseUrl: notarioMtUrl,
				env: baseEnv(),
			})
		)

		assert.throws(
			() =>
				assertOperatorTargetAllowed({
					branch: "mt/notario-schema-foundation",
					databaseUrl: qlegalMtUrl,
					env: baseEnv(),
				}),
			/NOTARIO_MT_DATABASE_URL/
		)
	})

	it("allows merged backend branch only when DATABASE_URL matches QLEGAL_MERGED_DATABASE_URL", () => {
		assert.doesNotThrow(() =>
			assertOperatorTargetAllowed({
				branch: "mt/qlegal-notario-merged-backend",
				databaseUrl: mergedUrl,
				env: baseEnv(),
			})
		)

		assert.throws(
			() =>
				assertOperatorTargetAllowed({
					branch: "mt/qlegal-notario-merged-backend",
					databaseUrl: qlegalMtUrl,
					env: baseEnv(),
				}),
			/QLEGAL_MERGED_DATABASE_URL/
		)
	})

	it("rejects source database URLs without leaking them", () => {
		assertDoesNotLeakUrl(
			() =>
				assertOperatorTargetAllowed({
					branch: "mt/qlegal-schema-foundation",
					databaseUrl: sourceQlegalUrl,
					env: baseEnv(),
				}),
			sourceQlegalUrl
		)

		assertDoesNotLeakUrl(
			() =>
				assertOperatorTargetAllowed({
					branch: "r/admin-signin",
					databaseUrl: sourceNotarioUrl,
					env: {
						...baseEnv(),
						[OPERATOR_TARGET_CONFIRMATION_ENV]: "1",
					},
				}),
			sourceNotarioUrl
		)
	})

	it("requires explicit confirmation on non-MT branches", () => {
		assert.throws(
			() =>
				assertOperatorTargetAllowed({
					branch: "r/admin-signin",
					databaseUrl: qlegalMtUrl,
					env: baseEnv(),
				}),
			new RegExp(OPERATOR_TARGET_CONFIRMATION_ENV)
		)

		assert.doesNotThrow(() =>
			assertOperatorTargetAllowed({
				branch: "r/admin-signin",
				databaseUrl: qlegalMtUrl,
				env: {
					...baseEnv(),
					[OPERATOR_TARGET_CONFIRMATION_ENV]: "1",
				},
			})
		)
	})

	it("requires DATABASE_URL and the branch-specific target env var", () => {
		assert.throws(
			() =>
				assertOperatorTargetAllowed({
					branch: "mt/qlegal-schema-foundation",
					databaseUrl: undefined,
					env: baseEnv(),
				}),
			/DATABASE_URL/
		)

		assert.throws(
			() =>
				assertOperatorTargetAllowed({
					branch: "mt/qlegal-schema-foundation",
					databaseUrl: qlegalMtUrl,
					env: {},
				}),
			/QLEGAL_MT_DATABASE_URL/
		)
	})
})
