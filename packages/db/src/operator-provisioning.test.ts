import assert from "node:assert/strict"
import { describe, it } from "node:test"

import {
	type PlatformRole,
	provisionOperator,
	rotateOperatorPassword,
} from "./operator-provisioning.ts"

type UserRow = {
	id: string
	name: string
	email: string
	emailVerified: boolean
	image: string | null
	platformRole: PlatformRole
	deletedAt: Date | null
	createdAt: Date
	updatedAt: Date
	phoneE164?: string | null
}

type AccountRow = {
	id: string | null
	accountId: string
	providerId: string
	userId: string
	password: string | null
	createdAt: Date
	updatedAt: Date
}

class FakeOperatorDb {
	readonly users = new Map<string, UserRow>()
	readonly accounts = new Map<string, AccountRow>()

	async findUserByEmail(email: string): Promise<UserRow | null> {
		return [...this.users.values()].find(user => user.email === email) ?? null
	}

	async findCredentialAccount(userId: string): Promise<AccountRow | null> {
		return this.accounts.get(`credential:${userId}`) ?? null
	}

	async insertUser(row: UserRow): Promise<void> {
		this.users.set(row.id, row)
	}

	async updateUser(userId: string, patch: Partial<UserRow>): Promise<void> {
		const existing = this.users.get(userId)
		if (!existing) throw new Error(`Missing user ${userId}`)
		this.users.set(userId, { ...existing, ...patch })
	}

	async insertCredentialAccount(row: AccountRow): Promise<void> {
		this.accounts.set(`credential:${row.accountId}`, row)
	}

	async updateCredentialAccount(userId: string, patch: Partial<AccountRow>): Promise<void> {
		const existing = this.accounts.get(`credential:${userId}`)
		if (!existing) throw new Error(`Missing account ${userId}`)
		this.accounts.set(`credential:${userId}`, { ...existing, ...patch })
	}
}

describe("provisionOperator", () => {
	it("creates a new super admin user and credential account", async () => {
		const db = new FakeOperatorDb()

		const result = await provisionOperator(db, {
			role: "super_admin",
			email: "Owner@Example.com",
			name: "Owner",
			password: "correct horse battery staple",
		})

		assert.equal(result.email, "owner@example.com")
		assert.equal(result.role, "super_admin")
		assert.equal(result.userCreated, true)
		assert.equal(result.credentialCreated, true)
		assert.equal(result.passwordChanged, true)

		const user = await db.findUserByEmail("owner@example.com")
		assert.equal(user?.platformRole, "super_admin")
		assert.equal(user?.emailVerified, true)
		assert.equal(user?.deletedAt, null)

		const credential = await db.findCredentialAccount(result.userId)
		assert.equal(credential?.providerId, "credential")
		assert.equal(credential?.accountId, result.userId)
		assert.ok(credential?.password)
		assert.notEqual(credential?.password, "correct horse battery staple")
	})

	it("adopts an existing operator and preserves the password by default", async () => {
		const db = new FakeOperatorDb()
		const now = new Date("2026-10-14T00:00:00.000Z")
		db.users.set("existing-user", {
			id: "existing-user",
			name: "Existing",
			email: "admin@example.com",
			emailVerified: false,
			image: null,
			platformRole: "super_admin",
			deletedAt: null,
			createdAt: now,
			updatedAt: now,
			phoneE164: "+639171234567",
		})
		db.accounts.set("credential:existing-user", {
			id: "existing-account",
			accountId: "existing-user",
			providerId: "credential",
			userId: "existing-user",
			password: "old-hash",
			createdAt: now,
			updatedAt: now,
		})

		const result = await provisionOperator(db, {
			role: "admin",
			email: "admin@example.com",
			name: "Adopted Admin",
			password: "new-password-that-must-not-apply",
		})

		assert.equal(result.userId, "existing-user")
		assert.equal(result.userCreated, false)
		assert.equal(result.credentialCreated, false)
		assert.equal(result.passwordChanged, false)

		const user = db.users.get("existing-user")
		assert.equal(user?.platformRole, "admin")
		assert.equal(user?.phoneE164, "+639171234567")
		assert.equal(db.accounts.get("credential:existing-user")?.password, "old-hash")
	})

	it("creates a missing credential account for an existing operator", async () => {
		const db = new FakeOperatorDb()
		const now = new Date("2026-10-14T00:00:00.000Z")
		db.users.set("operator-user", {
			id: "operator-user",
			name: "Operator",
			email: "operator@example.com",
			emailVerified: true,
			image: null,
			platformRole: "admin",
			deletedAt: null,
			createdAt: now,
			updatedAt: now,
		})

		const result = await provisionOperator(db, {
			role: "admin",
			email: "operator@example.com",
			password: "credential-password",
		})

		assert.equal(result.userCreated, false)
		assert.equal(result.credentialCreated, true)
		assert.equal(result.passwordChanged, true)
		assert.ok(db.accounts.get("credential:operator-user")?.password)
	})

	it("promotes an existing non-operator account without deleting unrelated fields", async () => {
		const db = new FakeOperatorDb()
		const now = new Date("2026-10-14T00:00:00.000Z")
		db.users.set("normal-user", {
			id: "normal-user",
			name: "Normal User",
			email: "normal@example.com",
			emailVerified: false,
			image: "https://example.com/avatar.png",
			platformRole: "none",
			deletedAt: new Date("2026-01-01T00:00:00.000Z"),
			createdAt: now,
			updatedAt: now,
			phoneE164: "+639181234567",
		})

		const result = await provisionOperator(db, {
			role: "warehouse",
			email: "normal@example.com",
			password: "warehouse-password",
		})

		assert.equal(result.userCreated, false)
		const user = db.users.get("normal-user")
		assert.equal(user?.platformRole, "warehouse")
		assert.equal(user?.deletedAt, null)
		assert.equal(user?.image, "https://example.com/avatar.png")
		assert.equal(user?.phoneE164, "+639181234567")
	})
})

describe("rotateOperatorPassword", () => {
	it("requires an existing credential account and changes only the password", async () => {
		const db = new FakeOperatorDb()
		const now = new Date("2026-10-14T00:00:00.000Z")
		db.users.set("super-user", {
			id: "super-user",
			name: "Super",
			email: "super@example.com",
			emailVerified: true,
			image: null,
			platformRole: "super_admin",
			deletedAt: null,
			createdAt: now,
			updatedAt: now,
		})
		db.accounts.set("credential:super-user", {
			id: "super-account",
			accountId: "super-user",
			providerId: "credential",
			userId: "super-user",
			password: "old-hash",
			createdAt: now,
			updatedAt: now,
		})

		const result = await rotateOperatorPassword(db, {
			email: "super@example.com",
			password: "new-super-password",
		})

		assert.equal(result.userId, "super-user")
		assert.equal(result.passwordChanged, true)
		assert.notEqual(db.accounts.get("credential:super-user")?.password, "old-hash")
		assert.equal(db.users.get("super-user")?.platformRole, "super_admin")
	})
})
