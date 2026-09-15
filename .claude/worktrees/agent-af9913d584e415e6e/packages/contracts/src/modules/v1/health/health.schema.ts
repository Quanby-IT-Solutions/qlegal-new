import { z } from "zod"

const ServiceCheckSchema = z.object({
	status: z.enum(["up", "down"]),
	message: z.string().optional(),
})

export const LivenessCheckSchema = z.object({
	status: z.literal("ok"),
	timestamp: z.string(),
})

export const HealthCheckSchema = z.object({
	status: z.enum(["ok", "error"]),
	timestamp: z.string(),
})

export const ReadinessCheckSchema = HealthCheckSchema.extend({
	checks: z.object({
		database: ServiceCheckSchema,
	}),
})

export const DetailedHealthCheckSchema = ReadinessCheckSchema.extend({
	uptime: z.number(),
	version: z.string(),
	environment: z.string(),
})

export type LivenessCheck = z.infer<typeof LivenessCheckSchema>
export type HealthCheck = z.infer<typeof HealthCheckSchema>
export type ReadinessCheck = z.infer<typeof ReadinessCheckSchema>
export type DetailedHealthCheck = z.infer<typeof DetailedHealthCheckSchema>
