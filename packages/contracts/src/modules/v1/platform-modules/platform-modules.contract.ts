import { oc } from "@orpc/contract"
import { z } from "zod"

import { PlatformModuleStatusSchema, SetPlatformModuleSchema } from "./platform-modules.schema.js"

export const platformModulesContract = {
	getCommissionApplications: oc
		.route({
			method: "GET",
			path: "/platform-modules/commission-applications",
			summary: "Get Commission Applications module enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setCommissionApplications: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/commission-applications",
			summary: "Toggle Commission Applications module (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getNotarize: oc
		.route({
			method: "GET",
			path: "/platform-modules/notarize",
			summary: "Get Notarize (client book-appointments) module enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setNotarize: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/notarize",
			summary: "Toggle Notarize module (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getAppointments: oc
		.route({
			method: "GET",
			path: "/platform-modules/appointments",
			summary: "Get Appointments (ENP hub) module enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setAppointments: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/appointments",
			summary: "Toggle Appointments module (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getTokenPurchase: oc
		.route({
			method: "GET",
			path: "/platform-modules/token-purchase",
			summary: "Get token purchase module enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setTokenPurchase: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/token-purchase",
			summary: "Toggle token purchase module (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getPayments: oc
		.route({
			method: "GET",
			path: "/platform-modules/payments",
			summary: "Get online payments module enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setPayments: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/payments",
			summary: "Toggle online payments module (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getAltPayNet: oc
		.route({
			method: "GET",
			path: "/platform-modules/altpaynet",
			summary: "Get AltPayNet checkout enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setAltPayNet: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/altpaynet",
			summary: "Toggle AltPayNet checkout (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getEnpApproveLimit: oc
		.route({
			method: "GET",
			path: "/platform-modules/enp-approve-limit",
			summary: "Get ENP concurrent open-pool approve limit (3) enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setEnpApproveLimit: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/enp-approve-limit",
			summary: "Toggle ENP concurrent open-pool approve limit of 3 (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getQueuedSignerAdmission: oc
		.route({
			method: "GET",
			path: "/platform-modules/queued-signer-admission",
			summary: "Get queued one-at-a-time signer admission enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setQueuedSignerAdmission: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/queued-signer-admission",
			summary: "Toggle queued one-at-a-time signer admission on send-quote (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getPostpaidBilling: oc
		.route({
			method: "GET",
			path: "/platform-modules/postpaid-billing",
			summary: "Get ENP postpaid Qredit billing enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setPostpaidBilling: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/postpaid-billing",
			summary: "Toggle ENP postpaid Qredit billing (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getPostpaidStatementPayment: oc
		.route({
			method: "GET",
			path: "/platform-modules/postpaid-statement-payment",
			summary: "Get ENP postpaid statement payment enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setPostpaidStatementPayment: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/postpaid-statement-payment",
			summary: "Toggle ENP self-serve payment of monthly postpaid statements (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getDailyLiveness: oc
		.route({
			method: "GET",
			path: "/platform-modules/daily-liveness",
			summary: "Get ENP/client once-per-day liveness enabled state (public)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setDailyLiveness: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/daily-liveness",
			summary: "Toggle ENP/client once-per-day HyperVerge liveness (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),

	getEmailMfaDefault: oc
		.route({
			method: "GET",
			path: "/admin/platform-modules/email-mfa-default",
			summary: "Get the default email MFA setting for all users (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(z.object({}).default({}))
		.output(PlatformModuleStatusSchema),

	setEmailMfaDefault: oc
		.route({
			method: "POST",
			path: "/admin/platform-modules/email-mfa-default",
			summary: "Turn email MFA on/off for all users and new sign-ups (super_admin)",
			tags: ["PlatformModules"],
		})
		.input(SetPlatformModuleSchema)
		.output(PlatformModuleStatusSchema),
}
