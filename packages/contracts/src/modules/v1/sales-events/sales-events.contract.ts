import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateSalesEventQrResultSchema,
	CreateSalesEventQrSchema,
	CreateSalesEventSchema,
	DeleteSalesEventResultSchema,
	ListSalesEventsInputSchema,
	PublicSalesEventResolveSchema,
	PublicSalesEventSignInResultSchema,
	RevokeSalesEventQrResultSchema,
	SalesEventDetailSchema,
	SalesEventIdSchema,
	SalesEventListRowSchema,
	SalesEventPublicTokenInputSchema,
	SalesEventStatsSchema,
	UpdateSalesEventSchema,
} from "./sales-events.schema.js"

export const salesEventContract = {
	list: oc
		.route({
			method: "GET",
			path: "/sales-events",
			summary: "List sales events",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Events"],
		})
		.input(ListSalesEventsInputSchema)
		.output(z.array(SalesEventListRowSchema)),

	get: oc
		.route({
			method: "GET",
			path: "/sales-events/{id}",
			summary: "Get a sales event",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Events"],
		})
		.input(SalesEventIdSchema)
		.output(SalesEventDetailSchema),

	create: oc
		.route({
			method: "POST",
			path: "/sales-events",
			summary: "Create a sales event",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Events"],
		})
		.input(CreateSalesEventSchema)
		.output(SalesEventDetailSchema),

	update: oc
		.route({
			method: "PATCH",
			path: "/sales-events/{id}",
			summary: "Update a sales event",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Events"],
		})
		.input(UpdateSalesEventSchema)
		.output(SalesEventDetailSchema),

	delete: oc
		.route({
			method: "DELETE",
			path: "/sales-events/{id}",
			summary: "Delete a sales event",
			description:
				"Sales operators and super-admin oversight only. Removes the event, its QR codes, and related sign-ins.",
			tags: ["Sales Events"],
		})
		.input(SalesEventIdSchema)
		.output(DeleteSalesEventResultSchema),

	createQr: oc
		.route({
			method: "POST",
			path: "/sales-events/{id}/qr",
			summary: "Create or replace a sales event QR code",
			description:
				"Sales operators and super-admin oversight only. The public URL is returned and can be reloaded while encrypted token material is available.",
			tags: ["Sales Events"],
		})
		.input(CreateSalesEventQrSchema)
		.output(CreateSalesEventQrResultSchema),

	revokeQr: oc
		.route({
			method: "POST",
			path: "/sales-events/{id}/qr/revoke",
			summary: "Revoke the active sales event QR code",
			description: "Sales operators and super-admin oversight only; revocation is idempotent.",
			tags: ["Sales Events"],
		})
		.input(SalesEventIdSchema)
		.output(RevokeSalesEventQrResultSchema),

	stats: oc
		.route({
			method: "GET",
			path: "/sales-events/{id}/stats",
			summary: "Get sales event QR sign-in analytics",
			description: "Sales operators and super-admin oversight only.",
			tags: ["Sales Events"],
		})
		.input(SalesEventIdSchema)
		.output(SalesEventStatsSchema),

	resolvePublic: oc
		.route({
			method: "POST",
			path: "/sales-events/qr/resolve",
			summary: "Resolve a public sales event QR link",
			description:
				"Anonymous token-only route returning sanitized event display data. The token is accepted in the request body to avoid path/query logging.",
			tags: ["Sales Event QR"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(SalesEventPublicTokenInputSchema)
		.output(PublicSalesEventResolveSchema),

	signInPublic: oc
		.route({
			method: "POST",
			path: "/sales-events/qr/sign-in",
			summary: "Record an authenticated sales event QR sign-in",
			description:
				"Requires an authenticated QLegal session. Duplicate scans update metadata without increasing unique attendance. The token is accepted in the request body to avoid path/query logging.",
			tags: ["Sales Event QR"],
		})
		.input(SalesEventPublicTokenInputSchema)
		.output(PublicSalesEventSignInResultSchema),
}
