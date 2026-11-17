import type { Metadata } from "next"

import { can } from "@repo/contracts"

import { AdminForbidden } from "@/features/admin/components/admin-forbidden"
import { AdminProfessionalDetailContent } from "@/features/admin/professionals/components/admin-professional-detail-content"
import {
	parseProfessionalFilters,
	serializeProfessionalFilters,
} from "@/features/admin/professionals/lib/professionals-view"
import { loadSessionBootstrap } from "@/features/dashboard/server/load-session-bootstrap"

export const metadata: Metadata = {
	title: "Professional",
}

type Props = {
	params: Promise<{ userId: string }>
	searchParams: Promise<Record<string, string | string[] | undefined>>
}

/** T-008 design §9: audited dossier. "Back to list" keeps the list's query string. */
export default async function AdminProfessionalDetailPage({ params, searchParams }: Props) {
	const profile = await loadSessionBootstrap()
	if (profile && !can(profile.role, "professionals.view")) return <AdminForbidden />

	const { userId } = await params
	const raw = await searchParams
	const listQuery = serializeProfessionalFilters(
		parseProfessionalFilters({
			get: name => {
				const value = raw[name]
				return typeof value === "string" ? value : null
			},
		})
	)

	return (
		<AdminProfessionalDetailContent userId={decodeURIComponent(userId)} listQuery={listQuery} />
	)
}
