import type { INestApplication } from "@nestjs/common"
import helmet from "helmet"

export function configureSecurityHeaders(app: INestApplication): void {
	app.use(
		helmet({
			contentSecurityPolicy: false,
			crossOriginEmbedderPolicy: false,
			frameguard: { action: "deny" },
			hsts: {
				maxAge: 63_072_000,
				includeSubDomains: true,
				preload: true,
			},
			noSniff: true,
			referrerPolicy: { policy: "strict-origin-when-cross-origin" },
		})
	)
}
