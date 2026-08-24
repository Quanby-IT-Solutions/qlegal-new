import { z } from "zod"

export const WAREHOUSE_TOKEN_REQUEST_MIN = 1 as const
export const WAREHOUSE_TOKEN_REQUEST_MAX = 1_000_000 as const

export const PlatformTokenSupplyStatusEnum = z.enum([
	"pending",
	"approved",
	"rejected",
	"cancelled",
])

export const WarehouseTokenLedgerEntryTypeEnum = z.enum(["mint", "supply", "supply_reversal"])

export const PlatformTokenLedgerEntryTypeEnum = z.enum(["warehouse_supply", "sub_org_allocation"])

export const WarehouseTokenLedgerEntrySchema = z.object({
	id: z.string(),
	amountTokens: z.number().int(),
	balanceAfterTokens: z.number().int(),
	entryType: WarehouseTokenLedgerEntryTypeEnum,
	supplyRequestId: z.string().nullable(),
	createdAt: z.string(),
})

export const PlatformTokenLedgerEntrySchema = z.object({
	id: z.string(),
	amountTokens: z.number().int(),
	balanceAfterTokens: z.number().int(),
	entryType: PlatformTokenLedgerEntryTypeEnum,
	supplyRequestId: z.string().nullable(),
	allocationRequestId: z.string().nullable(),
	createdAt: z.string(),
})

export const WarehouseInventorySchema = z.object({
	availableTokens: z.number().int().nonnegative(),
	notarioPhAvailableTokens: z.number().int().nonnegative(),
	recentLedger: z.array(WarehouseTokenLedgerEntrySchema),
	updatedAt: z.string(),
})

export const PlatformInventorySchema = z.object({
	availableTokens: z.number().int().nonnegative(),
	warehouseAvailableTokens: z.number().int().nonnegative(),
	openRequest: z
		.object({
			id: z.string(),
			requestedTokens: z.number().int().positive(),
			status: PlatformTokenSupplyStatusEnum,
			createdAt: z.string(),
		})
		.nullable(),
	recentLedger: z.array(PlatformTokenLedgerEntrySchema),
	updatedAt: z.string(),
})

export const PlatformTokenSupplyRequestSchema = z.object({
	id: z.string(),
	requestedByUserId: z.string(),
	requestedByName: z.string(),
	requestedByEmail: z.string().email(),
	requestedTokens: z.number().int().positive(),
	status: PlatformTokenSupplyStatusEnum,
	rejectedReason: z.string().nullable(),
	createdAt: z.string(),
	decidedAt: z.string().nullable(),
	updatedAt: z.string(),
})

export const ListPlatformTokenSupplyRequestsInputSchema = z.object({
	status: PlatformTokenSupplyStatusEnum.optional(),
	limit: z.coerce.number().int().min(1).max(200).optional().default(50),
	offset: z.coerce.number().int().min(0).optional().default(0),
})

export const ListPlatformTokenSupplyRequestsResultSchema = z.object({
	items: z.array(PlatformTokenSupplyRequestSchema),
	total: z.number().int().nonnegative(),
})

export const StockWarehouseTokensInputSchema = z.object({
	tokens: z.number().int().min(WAREHOUSE_TOKEN_REQUEST_MIN).max(WAREHOUSE_TOKEN_REQUEST_MAX),
})

export const DirectSupplyTokensInputSchema = z.object({
	tokens: z.number().int().min(WAREHOUSE_TOKEN_REQUEST_MIN).max(WAREHOUSE_TOKEN_REQUEST_MAX),
})

export const CreatePlatformTokenSupplyInputSchema = z.object({
	requestedTokens: z
		.number()
		.int()
		.min(WAREHOUSE_TOKEN_REQUEST_MIN)
		.max(WAREHOUSE_TOKEN_REQUEST_MAX),
})

export const DecidePlatformTokenSupplyInputSchema = z.object({
	requestId: z.string().min(1),
	reason: z.string().trim().max(500).optional(),
})

export const WarehouseSupplyResultSchema = z.object({
	warehouseAvailableTokens: z.number().int().nonnegative(),
	notarioPhAvailableTokens: z.number().int().nonnegative(),
	request: PlatformTokenSupplyRequestSchema.nullable(),
})

export type WarehouseInventory = z.infer<typeof WarehouseInventorySchema>
export type PlatformInventory = z.infer<typeof PlatformInventorySchema>
export type PlatformTokenSupplyRequest = z.infer<typeof PlatformTokenSupplyRequestSchema>
export type ListPlatformTokenSupplyRequestsResult = z.infer<
	typeof ListPlatformTokenSupplyRequestsResultSchema
>
export type WarehouseSupplyResult = z.infer<typeof WarehouseSupplyResultSchema>
export type WarehouseTokenLedgerEntry = z.infer<typeof WarehouseTokenLedgerEntrySchema>
export type PlatformTokenLedgerEntry = z.infer<typeof PlatformTokenLedgerEntrySchema>
