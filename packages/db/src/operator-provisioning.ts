import { randomUUID } from "node:crypto"
import { hashPassword } from "better-auth/crypto"
import { and, eq } from "drizzle-orm"

import type { DBClient } from "./client.js"
import { accounts, auditEvents, users } from "./schema.js"

export const OPERATOR_ROLES = ["admin", "super_admin", "warehouse", "accounting", "sales"] as const

export type OperatorRole = (typeof OPERATOR_ROLES)[number]
export type PlatformRole =
	| "none"
	| "admin"
	| "super_admin"
	| "maxwell"
	| "sub_org_admin"
	| "secretary"
	| "warehouse"
	| "accounting"
	| "sales"

export type ProvisionOperatorInput = {
	role: OperatorRole
	email: string
	name?: string
	password?: string
	rotatePassword?: boolean
	/**
	 * T-009 L4. `"sync"` (default, the explicit `pnpm operator:provision` CLI) updates an existing
	 * account to this role and audits a role change. `"createOnly"` (app boot) never touches an
	 * existing account: no role, name, password or restore changes.
	 */
	existingUser?: "sync" | "createOnly"
}

export type ProvisionOperatorResult = {
	userId: string
	email: string
	role: OperatorRole
	userCreated: boolean
	credentialCreated: boolean
	passwordChanged: boolean
	/** The account already existed and was left untouched (`existingUser: "createOnly"`). */
	skippedExisting: boolean
	/** Role before this call when it changed an existing account's role, else null. */
	previousRole: PlatformRole | null
}

type OperatorUserRow = {
	id: string
	name: string
	email: string
	emailVerified: boolean
	image: string | null
	platformRole: PlatformRole
	deletedAt: Date | null
	createdAt: Date
	updatedAt: Date
}

type OperatorAccountRow = {
	id: string | null
	accountId: string
	providerId: string
	userId: string
	password: string | null
	createdAt: Date
	updatedAt: Date
}

type OperatorProvisioningStore = {
	findUserByEmail(email: string): Promise<OperatorUserRow | null>
	findCredentialAccount(userId: string): Promise<OperatorAccountRow | null>
	insertUser(row: OperatorUserRow): Promise<void>
	updateUser(userId: string, patch: Partial<OperatorUserRow>): Promise<void>
	insertCredentialAccount(row: OperatorAccountRow): Promise<void>
	updateCredentialAccount(userId: string, patch: Partial<OperatorAccountRow>): Promise<void>
	/** Writes an `audit_events` row (optional for in-memory stores). */
	insertAuditEvent?(row: {
		eventType: string
		targetTable: string
		targetId: string
		payload: Record<string, unknown>
	}): Promise<void>
}

const LEGACY_LOCAL_OPERATOR_IDS: Record<string, string> = {
	"admin@qlegal.local": "dev-user-admin",
	"superadmin@qlegal.local": "dev-user-super-admin",
	"warehouse@qlegal.local": "dev-user-warehouse",
	"accounting@qlegal.local": "dev-user-accounting",
	"sales@qlegal.local": "dev-user-sales",
}

function isOperatorProvisioningStore(
	db: DBClient | OperatorProvisioningStore
): db is OperatorProvisioningStore {
	return "findUserByEmail" in db
}

function normalizeEmail(email: string): string {
	const normalized = email.trim().toLowerCase()
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
		throw new Error("Operator email must be a valid email address")
	}
	return normalized
}

function assertOperatorRole(role: string): asserts role is OperatorRole {
	if (!OPERATOR_ROLES.includes(role as OperatorRole)) {
		throw new Error(`Unsupported operator role "${role}"`)
	}
}

function defaultNameFor(email: string): string {
	return email
		.split("@")[0]!
		.split(/[._-]+/)
		.filter(Boolean)
		.map(part => part.charAt(0).toUpperCase() + part.slice(1))
		.join(" ")
}

function createOperatorUserId(email: string): string {
	return LEGACY_LOCAL_OPERATOR_IDS[email] ?? `operator-${randomUUID()}`
}

function createCredentialAccountId(userId: string): string {
	return `operator-account-${userId}`
}

function requirePassword(password: string | undefined, reason: string): string {
	const trimmed = password?.trim()
	if (!trimmed) throw new Error(`Operator password is required to ${reason}`)
	return trimmed
}

function storeFor(db: DBClient | OperatorProvisioningStore): OperatorProvisioningStore {
	if (isOperatorProvisioningStore(db)) return db

	return {
		async findUserByEmail(email) {
			const [row] = await db.select().from(users).where(eq(users.email, email)).limit(1)
			return row ?? null
		},
		async findCredentialAccount(userId) {
			const [row] = await db
				.select()
				.from(accounts)
				.where(and(eq(accounts.providerId, "credential"), eq(accounts.accountId, userId)))
				.limit(1)
			return row ?? null
		},
		async insertUser(row) {
			await db.insert(users).values(row)
		},
		async updateUser(userId, patch) {
			await db.update(users).set(patch).where(eq(users.id, userId))
		},
		async insertCredentialAccount(row) {
			await db.insert(accounts).values(row)
		},
		async updateCredentialAccount(userId, patch) {
			await db
				.update(accounts)
				.set(patch)
				.where(and(eq(accounts.providerId, "credential"), eq(accounts.accountId, userId)))
		},
		async insertAuditEvent(row) {
			await db.insert(auditEvents).values({ actorUserId: null, subOrgId: null, ...row })
		},
	}
}

export async function provisionOperator(
	db: DBClient | OperatorProvisioningStore,
	input: ProvisionOperatorInput
): Promise<ProvisionOperatorResult> {
	assertOperatorRole(input.role)
	const email = normalizeEmail(input.email)
	const store = storeFor(db)
	const existingUser = await store.findUserByEmail(email)
	if (existingUser && input.existingUser === "createOnly") {
		return {
			userId: existingUser.id,
			email,
			role: input.role,
			userCreated: false,
			credentialCreated: false,
			passwordChanged: false,
			skippedExisting: true,
			previousRole: null,
		}
	}
	const now = new Date()
	const userId = existingUser?.id ?? createOperatorUserId(email)
	const name = input.name?.trim() || existingUser?.name || defaultNameFor(email)
	let userCreated = false

	const previousRole =
		existingUser && existingUser.platformRole !== input.role ? existingUser.platformRole : null
	if (existingUser) {
		await store.updateUser(userId, {
			name,
			emailVerified: true,
			platformRole: input.role,
			deletedAt: null,
			updatedAt: now,
		})
		if (previousRole !== null) {
			await store.insertAuditEvent?.({
				eventType: "admin_user_role_updated",
				targetTable: "users",
				targetId: userId,
				payload: {
					source: "operator_provision",
					targetId: userId,
					before: { platformRole: previousRole },
					after: { platformRole: input.role },
				},
			})
		}
	} else {
		await store.insertUser({
			id: userId,
			name,
			email,
			emailVerified: true,
			image: null,
			platformRole: input.role,
			deletedAt: null,
			createdAt: now,
			updatedAt: now,
		})
		userCreated = true
	}

	const existingCredential = await store.findCredentialAccount(userId)
	const credentialCreated = !existingCredential
	let passwordChanged = false

	if (!existingCredential) {
		const passwordHash = await hashPassword(
			requirePassword(input.password, "create a credential account")
		)
		await store.insertCredentialAccount({
			id: createCredentialAccountId(userId),
			accountId: userId,
			providerId: "credential",
			userId,
			password: passwordHash,
			createdAt: now,
			updatedAt: now,
		})
		passwordChanged = true
	} else if (input.rotatePassword) {
		const passwordHash = await hashPassword(requirePassword(input.password, "rotate the password"))
		await store.updateCredentialAccount(userId, {
			id: existingCredential.id ?? createCredentialAccountId(userId),
			userId,
			password: passwordHash,
			updatedAt: now,
		})
		passwordChanged = true
	}

	return {
		userId,
		email,
		role: input.role,
		userCreated,
		credentialCreated,
		passwordChanged,
		skippedExisting: false,
		previousRole,
	}
}

export async function rotateOperatorPassword(
	db: DBClient | OperatorProvisioningStore,
	input: { email: string; password: string }
): Promise<ProvisionOperatorResult> {
	const email = normalizeEmail(input.email)
	const store = storeFor(db)
	const user = await store.findUserByEmail(email)
	if (!user) throw new Error("Operator account does not exist")
	assertOperatorRole(user.platformRole)

	const credential = await store.findCredentialAccount(user.id)
	if (!credential) throw new Error("Operator credential account does not exist")

	return provisionOperator(db, {
		role: user.platformRole,
		email,
		name: user.name,
		password: input.password,
		rotatePassword: true,
	})
}
