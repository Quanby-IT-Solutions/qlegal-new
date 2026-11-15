import { Controller, Get, Res } from "@nestjs/common"
import { AllowAnonymous } from "@thallesp/nestjs-better-auth"
import type { Response } from "express"

import { PkiCrlService } from "./pki-crl.service"

/**
 * The CRL distribution point written into the Quanby Signing CA certificates
 * is `<web origin>/crl/quanby-signing-ca.crl`. The web app forwards that path
 * here; relying parties (Acrobat, Windows, OpenSSL) never authenticate, so
 * this route is public and the nginx edge sends `/api/*` straight to Nest.
 */
@Controller({ path: "pki", version: "1" })
@AllowAnonymous()
export class PkiController {
	constructor(private readonly crl: PkiCrlService) {}

	@Get("crl/quanby-signing-ca.crl")
	async quanbySigningCaCrl(@Res() res: Response): Promise<void> {
		const der = await this.crl.issuingCaCrl()
		res
			.status(200)
			.set({
				"Content-Type": "application/pkix-crl",
				"Content-Length": String(der.byteLength),
				"Cache-Control": "public, max-age=300",
			})
			.end(Buffer.from(der))
	}
}
