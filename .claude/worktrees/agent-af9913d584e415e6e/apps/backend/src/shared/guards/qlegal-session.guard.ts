import {
	Injectable,
	UnauthorizedException,
	type CanActivate,
	type ExecutionContext,
} from "@nestjs/common"
import { Reflector } from "@nestjs/core"
import type { Request } from "express"

/** Metadata keys set by `@thallesp/nestjs-better-auth` `@AllowAnonymous()` / `@OptionalAuth()`. */
const BETTER_AUTH_PUBLIC_KEY = "PUBLIC"
const BETTER_AUTH_OPTIONAL_KEY = "OPTIONAL"

/**
 * Requires a resolved Better Auth session (see {@link SessionContextService}).
 * Skips auth for `@AllowAnonymous()` and `@OptionalAuth()` routes.
 */
@Injectable()
export class QlegalSessionGuard implements CanActivate {
	constructor(private readonly reflector: Reflector) {}

	canActivate(context: ExecutionContext): boolean {
		if (this.isPublicRoute(context) || this.isOptionalRoute(context)) {
			return true
		}

		const req = context.switchToHttp().getRequest<Request>()
		if (!req.qlegalSessionContext?.userId) {
			throw new UnauthorizedException("Authentication required")
		}
		return true
	}

	private isPublicRoute(context: ExecutionContext): boolean {
		return this.readBetterAuthFlag(context, BETTER_AUTH_PUBLIC_KEY)
	}

	private isOptionalRoute(context: ExecutionContext): boolean {
		return this.readBetterAuthFlag(context, BETTER_AUTH_OPTIONAL_KEY)
	}

	private readBetterAuthFlag(context: ExecutionContext, key: string): boolean {
		return (
			this.reflector.getAllAndOverride<boolean>(key, [context.getHandler(), context.getClass()]) ===
			true
		)
	}
}
