export const OPERATOR_TARGET_CONFIRMATION_ENV = "OPERATOR_PROVISIONING_TARGET_CONFIRMED"

const SOURCE_DATABASE_ENV_VARS = ["SOURCE_QLEGAL_DB_URL", "SOURCE_NOTARIO_DB_URL"] as const

const BRANCH_TARGETS: Record<string, string> = {
	"mt/qlegal-schema-foundation": "QLEGAL_MT_DATABASE_URL",
	"mt/notario-schema-foundation": "NOTARIO_MT_DATABASE_URL",
	"mt/qlegal-notario-merged-backend": "QLEGAL_MERGED_DATABASE_URL",
}

function normalized(value: string | undefined): string | null {
	const trimmed = value?.trim()
	return trimmed ? trimmed : null
}

function isConfirmed(value: string | undefined): boolean {
	const asked = normalized(value)?.toLowerCase()
	return asked === "1" || asked === "true" || asked === "yes"
}

function sourceEnvFor(databaseUrl: string, env: NodeJS.ProcessEnv): string | null {
	for (const envVar of SOURCE_DATABASE_ENV_VARS) {
		if (normalized(env[envVar]) === databaseUrl) return envVar
	}
	return null
}

export function assertOperatorTargetAllowed(input: {
	branch: string
	databaseUrl?: string
	env: NodeJS.ProcessEnv
}): void {
	const databaseUrl = normalized(input.databaseUrl)
	if (!databaseUrl) {
		throw new Error("DATABASE_URL is required before operator provisioning")
	}

	const sourceEnv = sourceEnvFor(databaseUrl, input.env)
	if (sourceEnv) {
		throw new Error(
			`Refusing operator provisioning against ${sourceEnv}; source databases are read-only`
		)
	}

	const targetEnvVar = BRANCH_TARGETS[input.branch]
	if (targetEnvVar) {
		const targetUrl = normalized(input.env[targetEnvVar])
		if (!targetUrl) {
			throw new Error(`${targetEnvVar} must be set for operator provisioning on ${input.branch}`)
		}
		if (databaseUrl !== targetUrl) {
			throw new Error(
				`DATABASE_URL must be set from ${targetEnvVar} for operator provisioning on ${input.branch}`
			)
		}
		return
	}

	if (!isConfirmed(input.env[OPERATOR_TARGET_CONFIRMATION_ENV])) {
		throw new Error(
			`Set ${OPERATOR_TARGET_CONFIRMATION_ENV}=1 to confirm operator provisioning on branch ${input.branch}`
		)
	}
}
