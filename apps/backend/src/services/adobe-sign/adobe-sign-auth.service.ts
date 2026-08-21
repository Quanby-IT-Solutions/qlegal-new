import { Injectable } from "@nestjs/common"

import { adobeSignConfigured, env } from "@/config/env.config"

/**
 * Adobe Sign auth is a static Integration Key (Enterprise-tier bearer token,
 * valid up to 10 years / until revoked) — no OAuth dance, no token cache.
 * Simpler than DocusignAuthService by design.
 */
@Injectable()
export class AdobeSignAuthService {
	isConfigured(): boolean {
		return adobeSignConfigured()
	}

	private requireConfig(): { integrationKey: string; baseUrl: string } {
		if (!this.isConfigured()) {
			throw new Error("Adobe Sign is not configured")
		}
		return {
			integrationKey: env.ADOBE_SIGN_INTEGRATION_KEY!.trim(),
			baseUrl: env.ADOBE_SIGN_API_BASE_URL!.trim().replace(/\/$/, ""),
		}
	}

	/** Base URL for the account's API shard, e.g. https://api.sg1.adobesign.com. */
	get baseUrl(): string {
		return this.requireConfig().baseUrl
	}

	authHeaders(extra?: Record<string, string>): Record<string, string> {
		const { integrationKey } = this.requireConfig()
		return {
			Authorization: `Bearer ${integrationKey}`,
			...extra,
		}
	}
}
