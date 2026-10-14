import type {
	OperatorRole,
	ProvisionOperatorInput,
	ProvisionOperatorResult,
} from "../src/operator-provisioning.ts"
import { OPERATOR_ROLES } from "../src/operator-provisioning.ts"

type ProvisionArgs = {
	help: boolean
	role?: OperatorRole
	email?: string
}

type RotatePasswordArgs = {
	help: boolean
	email?: string
	password?: string
}

const DEFAULT_OPERATOR_CONFIG: Array<{
	role: OperatorRole
	email: string
	name: string
	passwordEnv: string
}> = [
	{
		role: "admin",
		email: "admin@qlegal.local",
		name: "Electronic Notarial Admin",
		passwordEnv: "DEV_ADMIN_PASSWORD",
	},
	{
		role: "super_admin",
		email: "superadmin@qlegal.local",
		name: "Quanby Legal Tech Team",
		passwordEnv: "DEV_SUPER_ADMIN_PASSWORD",
	},
	{
		role: "warehouse",
		email: "warehouse@qlegal.local",
		name: "Token Warehouse",
		passwordEnv: "DEV_WAREHOUSE_PASSWORD",
	},
	{
		role: "accounting",
		email: "accounting@qlegal.local",
		name: "QLegal Accounting",
		passwordEnv: "DEV_ACCOUNTING_PASSWORD",
	},
	{
		role: "sales",
		email: "sales@qlegal.local",
		name: "QLegal Sales",
		passwordEnv: "DEV_SALES_PASSWORD",
	},
]

const ROLE_PASSWORD_ENV: Record<OperatorRole, string> = {
	admin: "DEV_ADMIN_PASSWORD",
	super_admin: "DEV_SUPER_ADMIN_PASSWORD",
	warehouse: "DEV_WAREHOUSE_PASSWORD",
	accounting: "DEV_ACCOUNTING_PASSWORD",
	sales: "DEV_SALES_PASSWORD",
}

export const PROVISION_HELP = `Usage:
  pnpm operator:provision
  pnpm operator:provision --role <role> --email <email>

Creates or adopts operator accounts without rotating existing passwords.

Options:
  --role     One of: ${OPERATOR_ROLES.join(", ")}
  --email    Operator email for explicit provisioning
  --help     Show this help

Password sources:
  Explicit provisioning reads OPERATOR_PASSWORD first, then the role-specific DEV_*_PASSWORD.
  Default local provisioning reads configured DEV_*_PASSWORD values.`

export const ROTATE_PASSWORD_HELP = `Usage:
  pnpm operator:rotate-password --email <email>

Rotates the password for an existing operator credential account.

Options:
  --email    Operator email
  --help     Show this help

Password source:
  Set OPERATOR_PASSWORD to the new password.`

function valueFor(args: string[], flag: string): string | undefined {
	const index = args.indexOf(flag)
	if (index === -1) return undefined
	const value = args[index + 1]
	if (!value || value.startsWith("--")) throw new Error(`${flag} requires a value`)
	return value
}

function hasUnknownFlags(args: string[]): string | null {
	for (const arg of args) {
		if (arg.startsWith("--") && !["--role", "--email", "--help"].includes(arg)) return arg
	}
	return null
}

function normalizeEmail(email: string): string {
	const normalized = email.trim().toLowerCase()
	if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalized)) {
		throw new Error("Operator email must be a valid email address")
	}
	return normalized
}

function parseRole(role: string): OperatorRole {
	if (!OPERATOR_ROLES.includes(role as OperatorRole)) {
		throw new Error(`Unsupported operator role "${role}"`)
	}
	return role as OperatorRole
}

function envValue(env: NodeJS.ProcessEnv, name: string): string | undefined {
	const value = env[name]?.trim()
	return value ? value : undefined
}

export function parseProvisionArgs(args: string[]): ProvisionArgs {
	if (args.includes("--help")) return { help: true }
	const unknown = hasUnknownFlags(args)
	if (unknown) throw new Error(`Unknown option ${unknown}`)

	const roleValue = valueFor(args, "--role")
	const emailValue = valueFor(args, "--email")
	if (roleValue && !emailValue) throw new Error("--email is required when --role is provided")
	if (emailValue && !roleValue) throw new Error("--role is required when --email is provided")

	return {
		help: false,
		...(roleValue ? { role: parseRole(roleValue) } : {}),
		...(emailValue ? { email: normalizeEmail(emailValue) } : {}),
	}
}

export function buildProvisionRequests(
	args: ProvisionArgs,
	env: NodeJS.ProcessEnv
): ProvisionOperatorInput[] {
	if (args.help) return []
	if (args.role && args.email) {
		const password =
			envValue(env, "OPERATOR_PASSWORD") ?? envValue(env, ROLE_PASSWORD_ENV[args.role])
		if (!password) {
			throw new Error(
				`OPERATOR_PASSWORD or ${ROLE_PASSWORD_ENV[args.role]} is required for explicit provisioning`
			)
		}
		return [{ role: args.role, email: args.email, password }]
	}

	const requests = DEFAULT_OPERATOR_CONFIG.flatMap(config => {
		const password = envValue(env, config.passwordEnv)
		if (!password) return []
		return [
			{
				role: config.role,
				email: config.email,
				name: config.name,
				password,
			},
		]
	})

	if (requests.length === 0) {
		throw new Error(
			"No default operator passwords configured; set DEV_ADMIN_PASSWORD, DEV_SUPER_ADMIN_PASSWORD, DEV_WAREHOUSE_PASSWORD, DEV_ACCOUNTING_PASSWORD, or DEV_SALES_PASSWORD"
		)
	}
	return requests
}

export function parseRotatePasswordArgs(
	args: string[],
	env: NodeJS.ProcessEnv
): RotatePasswordArgs {
	if (args.includes("--help")) return { help: true }
	const unknown = hasUnknownFlags(args)
	if (unknown) throw new Error(`Unknown option ${unknown}`)

	const emailValue = valueFor(args, "--email")
	if (!emailValue) throw new Error("--email is required")
	const password = envValue(env, "OPERATOR_PASSWORD")
	if (!password) throw new Error("OPERATOR_PASSWORD is required to rotate an operator password")

	return {
		help: false,
		email: normalizeEmail(emailValue),
		password,
	}
}

export function formatProvisionResult(result: ProvisionOperatorResult): string {
	return [
		`operator=${result.email}`,
		`role=${result.role}`,
		`userCreated=${result.userCreated}`,
		`credentialCreated=${result.credentialCreated}`,
		`passwordChanged=${result.passwordChanged}`,
	].join(" ")
}
