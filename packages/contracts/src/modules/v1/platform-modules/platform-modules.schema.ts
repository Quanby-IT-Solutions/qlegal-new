import { z } from "zod"

/** Public status of a boolean platform module kill-switch. */
export const PlatformModuleStatusSchema = z.object({
	enabled: z.boolean(),
})

/** Super-admin payload to toggle a boolean platform module. */
export const SetPlatformModuleSchema = z.object({
	enabled: z.boolean(),
})

/** @deprecated Prefer PlatformModuleStatusSchema — kept for existing imports. */
export const CommissionApplicationsModuleStatusSchema = PlatformModuleStatusSchema
/** @deprecated Prefer SetPlatformModuleSchema — kept for existing imports. */
export const SetCommissionApplicationsModuleSchema = SetPlatformModuleSchema

export type PlatformModuleStatus = z.infer<typeof PlatformModuleStatusSchema>
export type SetPlatformModuleInput = z.infer<typeof SetPlatformModuleSchema>

export type CommissionApplicationsModuleStatus = PlatformModuleStatus
export type SetCommissionApplicationsModuleInput = SetPlatformModuleInput
