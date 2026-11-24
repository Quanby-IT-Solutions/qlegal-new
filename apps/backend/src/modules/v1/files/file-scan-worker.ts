import "../../../load-backend-env"
import "../../../instrument"
import "reflect-metadata"

import * as Sentry from "@sentry/nestjs"

import { env } from "@/config/env.config"

import { ClamAvClient } from "./clamav.client"
import { FileScanNotifier } from "./file-scan-notifier"
import { FileScanWorker } from "./file-scan.worker"
import { createFileStorageAdapter } from "./file-storage.adapter"

if (!env.FILE_SCAN_OPERATOR_EMAIL) {
	throw new Error("FILE_SCAN_OPERATOR_EMAIL is required for the file-scan worker")
}

const worker = new FileScanWorker(
	createFileStorageAdapter(env),
	new ClamAvClient(env.CLAMAV_HOST, env.CLAMAV_PORT, env.CLAMAV_TIMEOUT_MS),
	new FileScanNotifier()
)

const shutdown = () => worker.requestStop()
process.once("SIGTERM", shutdown)
process.once("SIGINT", shutdown)

void worker.run().catch(async error => {
	console.error("file-scan worker terminated", error)
	Sentry.captureException(error)
	await Sentry.flush(2000)
	process.exitCode = 1
})
