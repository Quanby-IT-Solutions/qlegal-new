import {
	ConflictException,
	ForbiddenException,
	GoneException,
	HttpException,
	Injectable,
	NotFoundException,
} from "@nestjs/common"
import { createHash, randomBytes, randomUUID, timingSafeEqual } from "node:crypto"
import { ORPCError } from "@orpc/server"
import type { Express } from "express"

import { QKYC_ID_TYPES } from "@/services/qkyc/qkyc.client"
import { env } from "@/config/env.config"
import { discardTempUpload } from "@/modules/v1/files/files.service"

import { InhouseKycService, type InhouseKycResult, type KycFiles } from "./inhouse-kyc.service"
import { OnboardingService } from "./onboarding.service"

/**
 * "Continue on your phone" for the in-house eKYC capture (laptop webcams often cannot focus on an ID card).
 * The signed-in desktop session asks for a link; the link carries a random token (only its SHA-256 is kept),
 * is valid for QKYC_PHONE_HANDOFF_TTL_MIN minutes, opens on ONE device (the first phone to open it gets a
 * device secret; any other device is refused), and is used up by one completed verification.
 * The phone submits for the desktop user's account; the desktop dialog polls the status and shows the result.
 * Kept in memory: an API restart simply expires open links (the user asks for a new one).
 */
type HandoffStatus = "waiting" | "opened" | "submitting" | "done" | "expired" | "cancelled"

type Handoff = {
	id: string
	userId: string
	tokenHash: string
	deviceSecretHash: string | null
	status: HandoffStatus
	createdAt: number
	expiresAt: number
	openedAt: number | null
	result: InhouseKycResult | null
	error: string | null
}

const sha = (v: string) => createHash("sha256").update(v).digest("hex")

function sameHash(a: string, b: string): boolean {
	const x = Buffer.from(a, "hex")
	const y = Buffer.from(b, "hex")
	return x.length === y.length && timingSafeEqual(x, y)
}

@Injectable()
export class InhouseKycHandoffService {
	private readonly byId = new Map<string, Handoff>()
	private readonly byTokenHash = new Map<string, string>()
	private readonly opens = new Map<string, number[]>()

	constructor(
		private readonly inhouse: InhouseKycService,
		private readonly onboarding: OnboardingService
	) {}

	private ttlMs(): number {
		return env.QKYC_PHONE_HANDOFF_TTL_MIN * 60_000
	}

	private sweep(): void {
		const now = Date.now()
		for (const h of this.byId.values()) {
			if (now > h.expiresAt + 60 * 60_000) {
				this.byId.delete(h.id)
				this.byTokenHash.delete(h.tokenHash)
			} else if (now > h.expiresAt && (h.status === "waiting" || h.status === "opened")) {
				h.status = "expired"
			}
		}
	}

	async create(userId: string): Promise<{ handoffId: string; url: string; expiresAt: string }> {
		if (!this.inhouse.isEnabled())
			throw new NotFoundException("In-house identity verification is not enabled.")
		try {
			await this.onboarding.assertCanStartIdentityKyc(userId)
		} catch (error) {
			if (error instanceof ORPCError) throw new HttpException(error.message, error.status)
			throw error
		}
		this.sweep()
		// One live link per user: a new link cancels older ones.
		for (const h of this.byId.values()) {
			if (h.userId === userId && (h.status === "waiting" || h.status === "opened")) h.status = "cancelled"
		}
		const token = randomBytes(24).toString("base64url")
		const now = Date.now()
		const h: Handoff = {
			id: randomUUID(),
			userId,
			tokenHash: sha(token),
			deviceSecretHash: null,
			status: "waiting",
			createdAt: now,
			expiresAt: now + this.ttlMs(),
			openedAt: null,
			result: null,
			error: null,
		}
		this.byId.set(h.id, h)
		this.byTokenHash.set(h.tokenHash, h.id)
		const base = (env.PUBLIC_APP_URL ?? "").replace(/\/+$/, "")
		return { handoffId: h.id, url: base + "/kyc-phone/" + token, expiresAt: new Date(h.expiresAt).toISOString() }
	}

	status(userId: string, handoffId: string) {
		this.sweep()
		const h = this.byId.get(handoffId)
		if (!h || h.userId !== userId) throw new NotFoundException("Link not found.")
		return {
			handoffId: h.id,
			status: h.status,
			expiresAt: new Date(h.expiresAt).toISOString(),
			openedOnPhone: h.openedAt !== null,
			result: h.result,
			error: h.error,
		}
	}

	cancel(userId: string, handoffId: string) {
		const h = this.byId.get(handoffId)
		if (h && h.userId === userId && (h.status === "waiting" || h.status === "opened")) h.status = "cancelled"
		return { ok: true }
	}

	private lookup(token: string): Handoff {
		this.sweep()
		const id = typeof token === "string" && token.length >= 20 ? this.byTokenHash.get(sha(token)) : undefined
		const h = id ? this.byId.get(id) : undefined
		if (!h) throw new NotFoundException("This link is not valid. Start again from your computer.")
		if (h.status === "expired" || Date.now() > h.expiresAt)
			throw new GoneException("This link has expired. Start again from your computer.")
		if (h.status === "cancelled")
			throw new GoneException("This link was replaced by a newer one. Use the latest QR code.")
		if (h.status === "done") throw new GoneException("This link was already used.")
		return h
	}

	private assertDevice(h: Handoff, deviceSecret: unknown): void {
		if (!h.deviceSecretHash || typeof deviceSecret !== "string" || !deviceSecret) {
			throw new ForbiddenException("Open the link again on your phone.")
		}
		if (!sameHash(h.deviceSecretHash, sha(deviceSecret))) {
			throw new ConflictException("This link is already open on another device.")
		}
	}

	/** First open claims the link for this device. Re-opening on the same device keeps working. */
	open(token: string, deviceSecret: unknown, ip: string) {
		const now = Date.now()
		const recent = (this.opens.get(ip) ?? []).filter(t => now - t < 10 * 60_000)
		if (recent.length >= 30) throw new HttpException("Too many attempts. Please wait a few minutes.", 429)
		recent.push(now)
		this.opens.set(ip, recent)
		const h = this.lookup(token)
		let secret: string | null = null
		if (!h.deviceSecretHash) {
			secret = randomBytes(24).toString("base64url")
			h.deviceSecretHash = sha(secret)
			h.openedAt = now
			h.status = "opened"
		} else {
			this.assertDevice(h, deviceSecret)
		}
		return {
			deviceSecret: secret,
			expiresAt: new Date(h.expiresAt).toISOString(),
			idTypes: QKYC_ID_TYPES.map(t => ({ key: t.key, label: t.label, back: t.back })),
		}
	}

	async precheck(token: string, deviceSecret: unknown, file: Express.Multer.File | undefined, kind: unknown) {
		let h: Handoff
		try {
			h = this.lookup(token)
			this.assertDevice(h, deviceSecret)
		} catch (error) {
			await discardTempUpload(file)
			throw error
		}
		return this.inhouse.precheck(h.userId, file, kind)
	}

	async verify(token: string, deviceSecret: unknown, files: KycFiles, idTypeHint: unknown) {
		let h: Handoff
		try {
			h = this.lookup(token)
			this.assertDevice(h, deviceSecret)
			if (h.status === "submitting") throw new ConflictException("A check is already running.")
		} catch (error) {
			await discardTempUpload(files.idImage)
			await discardTempUpload(files.selfie)
			await discardTempUpload(files.idBack)
			throw error
		}
		h.status = "submitting"
		try {
			const result = await this.inhouse.verify(h.userId, files, idTypeHint, "phone")
			h.result = result
			h.error = null
			// An unreadable ID photo keeps the link open so the user can retake on the same phone.
			h.status = result.decision === "retake" ? "opened" : "done"
			return result
		} catch (error) {
			h.status = "opened"
			h.error = error instanceof Error ? error.message : "Verification failed"
			throw error
		}
	}
}
