import { z } from "zod"

import { HexColorSchema, TimestampFields } from "../shared/schemas.js"

export const SubOrgKindEnum = z.enum(["personal", "firm"])
export const SUB_ORG_DESCRIPTION_MAX_LENGTH = 2000
export const FIRM_DASHBOARD_HEADLINE_MAX_LENGTH = 120
export const FIRM_DASHBOARD_TAGLINE_MAX_LENGTH = 240

const SubOrgDescriptionSchema = z.string().max(SUB_ORG_DESCRIPTION_MAX_LENGTH)
const FirmDashboardHeadlineSchema = z.string().trim().max(FIRM_DASHBOARD_HEADLINE_MAX_LENGTH)
const FirmDashboardTaglineSchema = z.string().trim().max(FIRM_DASHBOARD_TAGLINE_MAX_LENGTH)

export const SubOrgSchema = z.object({
	id: z.string(),
	name: z.string(),
	slug: z.string(),
	description: SubOrgDescriptionSchema.nullable(),
	logoUrl: z.string().nullable(),
	primaryColor: HexColorSchema.nullable(),
	accentColor: HexColorSchema.nullable(),
	dashboardHeadline: FirmDashboardHeadlineSchema.nullable().optional(),
	dashboardTagline: FirmDashboardTaglineSchema.nullable().optional(),
	kind: SubOrgKindEnum,
	ownerName: z.string(),
	memberCount: z.number().int(),
	isActive: z.boolean(),
	...TimestampFields,
})

export const SubOrgMemberSchema = z.object({
	id: z.string(),
	userId: z.string(),
	subOrgId: z.string(),
	userName: z.string(),
	userEmail: z.string(),
	role: z.enum(["admin", "member"]),
	joinedAt: z.string(),
})

export const CreateSubOrgSchema = z.object({
	name: z.string().min(1).max(255),
	description: SubOrgDescriptionSchema.optional(),
})

export const SubOrgIdSchema = z.object({
	id: z.coerce.string(),
})

export type SubOrg = z.infer<typeof SubOrgSchema>
export type SubOrgMember = z.infer<typeof SubOrgMemberSchema>
export type CreateSubOrg = z.infer<typeof CreateSubOrgSchema>
