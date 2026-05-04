"use client"

import { Card, CardContent } from "@/core/components/ui/card"

import type { UserRole } from "../lib/fixtures"

interface RoleGateProps {
	role: UserRole
}

const ROLE_LABELS: Record<UserRole, string> = {
	enp: "ENP (Notary)",
	client: "Client",
	staff: "Staff",
	admin: "Admin",
}

export function RoleGate({ role }: RoleGateProps) {
	return (
		<Card>
			<CardContent className="py-12 text-center">
				<div className="text-destructive mx-auto mb-4 text-5xl">⛔</div>
				<h2 className="text-lg font-semibold">Access Restricted</h2>
				<p className="text-muted-foreground mt-1 text-sm">
					The Notarial Registry is only accessible to Electronic Notary Publics (ENP).
				</p>
				<p className="text-muted-foreground mt-2 text-xs">
					Your current role: <strong>{ROLE_LABELS[role]}</strong>
				</p>
			</CardContent>
		</Card>
	)
}
