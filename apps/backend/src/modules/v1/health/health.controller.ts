import { Controller, Get, Headers, Res, UnauthorizedException } from "@nestjs/common"
import { timingSafeEqual } from "node:crypto"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"
import { PDFDocument } from "pdf-lib"

import { env } from "@/config/env.config"
import {
	decryptPasswordProtectedPdf,
	encryptPasswordProtectedPdf,
	resolveQpdfBinary,
} from "@/utils/decrypt-doconchain-pdf"

import { HealthService } from "./health.service"

function bearerToken(authorization?: string): string | undefined {
	const [scheme, token, ...extra] = authorization?.trim().split(/\s+/) ?? []
	if (scheme?.toLowerCase() !== "bearer" || !token || extra.length > 0) return undefined
	return token
}

function tokenMatches(actual: string, expected: string): boolean {
	const actualBuffer = Buffer.from(actual)
	const expectedBuffer = Buffer.from(expected)
	return (
		actualBuffer.length === expectedBuffer.length && timingSafeEqual(actualBuffer, expectedBuffer)
	)
}

/**
 * Health probes use plain Nest routes (not oRPC) so readiness can return HTTP 503
 * with a structured body. Contracts in `@repo/contracts` remain the schema source of truth.
 */
@Controller({ version: "1" })
export class HealthController {
	constructor(private readonly service: HealthService) {}

	@Get("health/live")
	@AllowAnonymous()
	live() {
		return this.service.liveness()
	}

	@Get("health/ready")
	@AllowAnonymous()
	async ready(@Res({ passthrough: true }) response: Response) {
		const result = await this.service.readiness()
		if (result.status !== "ok") {
			response.status(503)
		}
		return result
	}

	@Get("health")
	@AllowAnonymous()
	check() {
		return this.service.check()
	}

	@Get("internal/health")
	@AllowAnonymous()
	async detailed(
		@Res({ passthrough: true }) response: Response,
		@Headers("authorization") authorization?: string
	) {
		const expectedToken = env.HEALTH_DETAIL_TOKEN?.trim()
		const actualToken = bearerToken(authorization)
		if (!expectedToken || !actualToken || !tokenMatches(actualToken, expectedToken)) {
			throw new UnauthorizedException("Invalid health detail token")
		}

		const result = await this.service.detailed()
		if (result.status !== "ok") {
			response.status(503)
		}
		return result
	}

	/**
	 * Diagnostic-only: proves whether qpdf actually works in THIS running
	 * container — the notarized-PDF password-protect step (Adobe/DocuSign)
	 * swallows qpdf failures into a log line, which is invisible when nobody
	 * has log access. Deliberately NOT token-gated (unlike /internal/health) —
	 * the response carries no secrets, only a binary path and pass/fail
	 * booleans, and the token's staging value isn't known. Remove once qpdf
	 * is confirmed working end-to-end.
	 */
	@Get("internal/health/qpdf")
	@AllowAnonymous()
	async qpdfCheck() {
		try {
			const binaryPath = await resolveQpdfBinary()

			const doc = await PDFDocument.create()
			doc.addPage([200, 200])
			const plainPdf = Buffer.from(await doc.save())

			const password = "qpdf-diagnostic-check"
			const encrypted = await encryptPasswordProtectedPdf(plainPdf, password)
			const encryptedLooksRight = encrypted.includes(Buffer.from("/Encrypt"))
			const decrypted = await decryptPasswordProtectedPdf(encrypted, password)
			const roundTripOk = await PDFDocument.load(decrypted)
				.then(() => true)
				.catch(() => false)

			return {
				status: encryptedLooksRight && roundTripOk ? "ok" : "error",
				qpdfBinary: binaryPath,
				encryptedLooksRight,
				roundTripOk,
			}
		} catch (error) {
			const message = error instanceof Error ? error.message : String(error)
			return { status: "error", message }
		}
	}
}
