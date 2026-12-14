"use client"

import * as React from "react"

import type { SecretaryKind } from "@repo/contracts"

const SecretaryKindContext = React.createContext<SecretaryKind>("enp")

export function SecretaryKindProvider({
	kind,
	children,
}: {
	kind: SecretaryKind | null | undefined
	children: React.ReactNode
}) {
	return (
		<SecretaryKindContext.Provider value={kind ?? "enp"}>{children}</SecretaryKindContext.Provider>
	)
}

/** Enterprise Secretaries have view-only access to appointments and document reviews (plus ENB registry). */
export function useIsEnterpriseSecretary(): boolean {
	return React.useContext(SecretaryKindContext) === "enterprise"
}

export const ENTERPRISE_SECRETARY_HREFS: ReadonlySet<string> = new Set([
	"/secretary",
	"/secretary/availability",
	"/secretary/requests",
	"/secretary/record-requests",
	"/secretary/registry",
])
