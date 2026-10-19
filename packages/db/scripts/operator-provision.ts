/// <reference types="node" />
import "dotenv/config"

import { execFileSync } from "node:child_process"

import { createDBClient } from "../src/client.ts"
import { provisionOperator } from "../src/operator-provisioning.ts"
import {
	buildProvisionRequests,
	formatProvisionResult,
	parseProvisionArgs,
	PROVISION_HELP,
} from "./operator-cli.ts"
import { assertOperatorTargetAllowed } from "./operator-target-guard.ts"

function currentBranch(): string {
	return execFileSync("git", ["branch", "--show-current"], { encoding: "utf8" }).trim()
}

async function main(): Promise<void> {
	const args = parseProvisionArgs(process.argv.slice(2))
	if (args.help) {
		console.log(PROVISION_HELP)
		return
	}

	assertOperatorTargetAllowed({
		branch: currentBranch(),
		databaseUrl: process.env.DATABASE_URL,
		env: process.env,
	})

	const db = createDBClient()
	const requests = buildProvisionRequests(args, process.env)
	for (const request of requests) {
		const result = await provisionOperator(db, request)
		console.log(formatProvisionResult(result))
	}
}

const isDirectExecution = process.argv[1]?.endsWith("operator-provision.ts") ?? false

if (isDirectExecution) {
	main().catch(error => {
		console.error(error instanceof Error ? error.message : error)
		process.exit(1)
	})
}
