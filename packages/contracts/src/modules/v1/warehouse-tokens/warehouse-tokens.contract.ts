import { oc } from "@orpc/contract"

import {
	CreatePlatformTokenSupplyInputSchema,
	DecidePlatformTokenSupplyInputSchema,
	DirectSupplyTokensInputSchema,
	ListPlatformTokenSupplyRequestsInputSchema,
	ListPlatformTokenSupplyRequestsResultSchema,
	PlatformInventorySchema,
	PlatformTokenSupplyRequestSchema,
	StockWarehouseTokensInputSchema,
	WarehouseInventorySchema,
	WarehouseSupplyResultSchema,
} from "./warehouse-tokens.schema.js"

export const warehouseTokensContract = {
	getWarehouseInventory: oc
		.route({
			method: "GET",
			path: "/warehouse-tokens/inventory",
			summary: "Get warehouse token inventory and recent ledger",
			tags: ["Warehouse Tokens"],
		})
		.output(WarehouseInventorySchema),

	stockWarehouse: oc
		.route({
			method: "POST",
			path: "/warehouse-tokens/stock",
			summary: "Mint tokens into the warehouse inventory",
			tags: ["Warehouse Tokens"],
		})
		.input(StockWarehouseTokensInputSchema)
		.output(WarehouseInventorySchema),

	directSupply: oc
		.route({
			method: "POST",
			path: "/warehouse-tokens/supply",
			summary: "Supply tokens from the warehouse to NotarioPH",
			tags: ["Warehouse Tokens"],
		})
		.input(DirectSupplyTokensInputSchema)
		.output(WarehouseSupplyResultSchema),

	listSupplyRequests: oc
		.route({
			method: "GET",
			path: "/warehouse-tokens/requests",
			summary: "List NotarioPH token supply requests (warehouse)",
			tags: ["Warehouse Tokens"],
		})
		.input(ListPlatformTokenSupplyRequestsInputSchema)
		.output(ListPlatformTokenSupplyRequestsResultSchema),

	approveSupply: oc
		.route({
			method: "POST",
			path: "/warehouse-tokens/requests/approve",
			summary: "Approve a NotarioPH token request and transfer from warehouse inventory",
			tags: ["Warehouse Tokens"],
		})
		.input(DecidePlatformTokenSupplyInputSchema)
		.output(WarehouseSupplyResultSchema),

	rejectSupply: oc
		.route({
			method: "POST",
			path: "/warehouse-tokens/requests/reject",
			summary: "Reject a NotarioPH token supply request",
			tags: ["Warehouse Tokens"],
		})
		.input(DecidePlatformTokenSupplyInputSchema)
		.output(PlatformTokenSupplyRequestSchema),

	getPlatformInventory: oc
		.route({
			method: "GET",
			path: "/warehouse-tokens/platform",
			summary: "Get NotarioPH token inventory supplied by the warehouse",
			tags: ["Warehouse Tokens"],
		})
		.output(PlatformInventorySchema),

	createSupplyRequest: oc
		.route({
			method: "POST",
			path: "/warehouse-tokens/platform/requests",
			summary: "Request tokens from the warehouse (NotarioPH superadmin)",
			tags: ["Warehouse Tokens"],
		})
		.input(CreatePlatformTokenSupplyInputSchema)
		.output(PlatformTokenSupplyRequestSchema),

	listMySupplyRequests: oc
		.route({
			method: "GET",
			path: "/warehouse-tokens/platform/requests",
			summary: "List NotarioPH token supply requests from the warehouse",
			tags: ["Warehouse Tokens"],
		})
		.output(ListPlatformTokenSupplyRequestsResultSchema),
}
