import { oc } from "@orpc/contract"
import { z } from "zod"

import {
	CreateOnboardingPartnerSchema,
	OnboardingPartnerIdSchema,
	OnboardingPartnerListResultSchema,
	OnboardingPartnerResolveSchema,
	OnboardingPartnerSchema,
	OnboardingPartnerTokenSchema,
	OnboardingPartnerVolumeResultSchema,
	UpdateOnboardingPartnerSchema,
} from "./onboarding-partners.schema.js"

export const onboardingPartnersContract = {
	listActive: oc
		.route({
			method: "GET",
			path: "/onboarding-partners",
			summary: "List active ENP onboarding partners",
			tags: ["Onboarding Partners"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.output(OnboardingPartnerListResultSchema),

	resolve: oc
		.route({
			method: "GET",
			path: "/onboarding-partners/resolve/{token}",
			summary: "Resolve ENP partner promo QR / join token or slug",
			tags: ["Onboarding Partners"],
			spec: spec => ({ ...spec, security: [] }),
		})
		.input(OnboardingPartnerTokenSchema)
		.output(OnboardingPartnerResolveSchema),

	adminList: oc
		.route({
			method: "GET",
			path: "/admin/onboarding-partners",
			summary: "List ENP onboarding partners (admin)",
			tags: ["Admin"],
		})
		.output(z.array(OnboardingPartnerSchema)),

	adminVolume: oc
		.route({
			method: "GET",
			path: "/admin/onboarding-partners/volume",
			summary: "ENP onboarding partner volume counts (admin)",
			tags: ["Admin"],
		})
		.output(OnboardingPartnerVolumeResultSchema),

	adminCreate: oc
		.route({
			method: "POST",
			path: "/admin/onboarding-partners",
			summary: "Create ENP onboarding partner (admin)",
			tags: ["Admin"],
		})
		.input(CreateOnboardingPartnerSchema)
		.output(OnboardingPartnerSchema),

	adminUpdate: oc
		.route({
			method: "POST",
			path: "/admin/onboarding-partners/update",
			summary: "Update ENP onboarding partner (admin)",
			tags: ["Admin"],
		})
		.input(UpdateOnboardingPartnerSchema)
		.output(OnboardingPartnerSchema),

	adminRotateToken: oc
		.route({
			method: "POST",
			path: "/admin/onboarding-partners/rotate-token",
			summary: "Rotate ENP onboarding partner join token (admin)",
			tags: ["Admin"],
		})
		.input(OnboardingPartnerIdSchema)
		.output(OnboardingPartnerSchema),
}
