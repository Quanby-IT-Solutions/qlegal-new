"use client"

import * as React from "react"

const RegistryActingEnpContext = React.createContext<string | undefined>(undefined)

/** When set, registry API calls operate the selected ENP's book (enterprise secretary). */
export function RegistryActingEnpProvider({
	actingEnpUserId,
	children,
}: {
	actingEnpUserId?: string | null
	children: React.ReactNode
}) {
	const value = actingEnpUserId?.trim() || undefined
	return (
		<RegistryActingEnpContext.Provider value={value}>{children}</RegistryActingEnpContext.Provider>
	)
}

export function useRegistryActingEnpUserId(): string | undefined {
	return React.useContext(RegistryActingEnpContext)
}

/** Spread into registry request bodies / query inputs. */
export function useRegistryActingScopeInput(): { actingEnpUserId?: string } {
	const actingEnpUserId = useRegistryActingEnpUserId()
	return actingEnpUserId ? { actingEnpUserId } : {}
}
