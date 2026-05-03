import { Global, type MiddlewareConsumer, Module, type NestModule } from "@nestjs/common"

import { SessionContextMiddleware } from "./session-context.middleware"
import { SessionContextService } from "./session-context.service"

@Global()
@Module({
	providers: [SessionContextService, SessionContextMiddleware],
	exports: [SessionContextService],
})
export class SessionModule implements NestModule {
	configure(consumer: MiddlewareConsumer): void {
		consumer.apply(SessionContextMiddleware).forRoutes("*")
	}
}
