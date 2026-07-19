import { oc } from "@orpc/contract"

import { HealthCheckSchema, LivenessCheckSchema, ReadinessCheckSchema } from "./health.schema.js"

/**
 * Health API contract
 * Liveness = process is up. Readiness = process can serve traffic (DB reachable).
 */
export const healthContract = {
	/**
	 * Liveness probe
	 * GET /health/live
	 */
	live: oc
		.route({
			method: "GET",
			path: "/health/live",
			summary: "Liveness check",
			description: "Returns 200 when the Nest process is running. Does not check dependencies.",
			tags: ["Health"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.output(LivenessCheckSchema),

	/**
	 * Readiness probe
	 * GET /health/ready
	 */
	ready: oc
		.route({
			method: "GET",
			path: "/health/ready",
			summary: "Readiness check",
			description:
				"Returns 200 when required dependencies are healthy, otherwise 503. Checks PostgreSQL.",
			tags: ["Health"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.output(ReadinessCheckSchema),

	/**
	 * Compatibility readiness alias
	 * GET /health
	 */
	check: oc
		.route({
			method: "GET",
			path: "/health",
			summary: "Health check (readiness alias)",
			description:
				"Compatibility alias for readiness. Prefer /health/ready for new probes. Returns 503 when dependencies fail.",
			tags: ["Health"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.output(HealthCheckSchema),
}
