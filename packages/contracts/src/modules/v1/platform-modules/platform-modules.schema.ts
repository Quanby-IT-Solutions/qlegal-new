import { z } from "zod"

/** Public status of the Commission Applications module. */
export const CommissionApplicationsModuleStatusSchema = z.object({
	enabled: z.boolean(),
})

/** Super-admin payload to toggle the Commission Applications module. */
export const SetCommissionApplicationsModuleSchema = z.object({
	enabled: z.boolean(),
})

export type CommissionApplicationsModuleStatus = z.infer<
	typeof CommissionApplicationsModuleStatusSchema
>
export type SetCommissionApplicationsModuleInput = z.infer<
	typeof SetCommissionApplicationsModuleSchema
>
