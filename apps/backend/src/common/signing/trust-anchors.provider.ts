import { loadConfiguredAnchors, type TrustAnchorStore } from "@repo/signing"

import type { SigningHostConfig } from "./signing-host.config"

export function createTrustAnchors(config: SigningHostConfig): TrustAnchorStore {
	return loadConfiguredAnchors({
		bundleName: config.trustAnchorsBundle,
		extraPem: config.trustAnchorsPem,
	})
}
