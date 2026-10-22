/// <reference types="node" />
import "dotenv/config"

import { execFileSync } from "node:child_process"

import { createDBClient } from "../src/client.ts"
import { rotateOperatorPassword } from "../src/operator-provisioning.ts"
import {
	formatProvisionResult,
	parseRotatePasswordArgs,
	ROTATE_PASSWORD_HELP,
} from "./operator-cli.ts"
import { assertOperatorTargetAllowed } from "./operator-target-guard.ts"

function currentBranch(): string {
	return execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim()
}

async function main(): Promise<void> {
	const args = parseRotatePasswordArgs(process.argv.slice(2), process.env)
	if (args.help) {
		console.log(ROTATE_PASSWORD_HELP)
		return
	}
	if (!args.email || !args.password) throw new Error("Email and password are required")

	assertOperatorTargetAllowed({
		branch: currentBranch(),
		databaseUrl: process.env.DATABASE_URL,
		env: process.env,
	})

	const db = createDBClient()
	const result = await rotateOperatorPassword(db, {
		email: args.email,
		password: args.password,
	})
	console.log(formatProvisionResult(result))
}

const isDirectExecution = process.argv[1]?.endsWith("operator-rotate-password.ts") ?? false

if (isDirectExecution) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exit(1)
	})
}
