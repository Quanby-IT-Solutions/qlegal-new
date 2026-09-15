import { VersioningType, type INestApplication } from "@nestjs/common"
import { APP_FILTER } from "@nestjs/core"
import { Test, type TestingModule } from "@nestjs/testing"
import { ORPCModule } from "@orpc/nest"
import type { Request, Response } from "express"

import { HttpExceptionFilter } from "@/common/filters/http-exception.filter"

/**
 * Mirrors bootstrap versioning/prefix for oRPC and versioned HTTP controllers.
 */
export function configureE2eHttpApp(app: INestApplication): void {
	app.setGlobalPrefix("api")
	app.enableVersioning({ type: VersioningType.URI })
}

type CreateFocusedE2eAppOptions = {
	imports?: Parameters<typeof Test.createTestingModule>[0]["imports"]
	controllers?: Parameters<typeof Test.createTestingModule>[0]["controllers"]
	providers?: Parameters<typeof Test.createTestingModule>[0]["providers"]
	includeOrpc?: boolean
}

/**
 * Boots a focused Nest app for HTTP E2E — no AppModule, no real DB/auth integrations.
 */
export async function createFocusedE2eApp(
	options: CreateFocusedE2eAppOptions
): Promise<{ app: INestApplication; moduleRef: TestingModule }> {
	const imports = [...(options.imports ?? [])]
	if (options.includeOrpc !== false) {
		imports.unshift(
			ORPCModule.forRoot({
				context: async (clientContext: object) => {
					const ctx = clientContext as Partial<{
						req: Request
						res: Response
						request: Request
						response: Response
					}>
					return {
						request: (ctx.request ?? ctx.req) as Request,
						response: (ctx.response ?? ctx.res) as Response,
						qlegal: null,
					}
				},
			})
		)
	}

	const moduleRef = await Test.createTestingModule({
		imports,
		controllers: options.controllers,
		providers: [
			...(options.providers ?? []),
			{
				provide: APP_FILTER,
				useClass: HttpExceptionFilter,
			},
		],
	}).compile()

	const app = moduleRef.createNestApplication()
	configureE2eHttpApp(app)
	await app.init()
	return { app, moduleRef }
}
