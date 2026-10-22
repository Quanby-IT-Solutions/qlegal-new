import { HttpException } from "@nestjs/common"
import { ORPCError } from "@orpc/server"

export function httpExceptionToOrpc(error: HttpException): never {
	const status = error.getStatus()
	const response = error.getResponse()
	let message = error.message
	if (typeof response === "object" && response !== null && "message" in response) {
		const raw = (response as { message: unknown }).message
		if (typeof raw === "string") message = raw
		else if (Array.isArray(raw)) message = raw.join(", ")
	}

	const code =
		status === 400
			? "BAD_REQUEST"
			: status === 401
				? "UNAUTHORIZED"
				: status === 403
					? "FORBIDDEN"
					: status === 404
						? "NOT_FOUND"
						: status === 409
							? "CONFLICT"
							: "INTERNAL_SERVER_ERROR"

	throw new ORPCError(code, { message })
}

/**
 * REST controllers only catch `HttpException`. An `ORPCError` thrown from a
 * shared helper otherwise becomes Nest's generic 500 "Internal server error".
 */
export function rethrowOrpcAsHttpException(error: unknown): never {
	if (error instanceof ORPCError) {
		const status = error.status
		throw new HttpException(error.message, status >= 400 && status <= 599 ? status : 500)
	}
	throw error
}

export async function runOrpcHandler<T>(fn: () => Promise<T>): Promise<T> {
	try {
		return await fn()
	} catch (error) {
		if (error instanceof HttpException) httpExceptionToOrpc(error)
		throw error
	}
}
