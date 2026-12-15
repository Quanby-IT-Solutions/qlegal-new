"use client"

import * as React from "react"

const RegistryActingEnpContext = React.createContext<string | undefined>(undefined)
const RegistryReadOnlyContext = React.createContext(false)

/**
 * When set, registry API calls read the selected ENP's book (secretary). Secretaries acting for an
 * ENP are view-only: `readOnly` defaults to true whenever an acting ENP is set, and every control
 * that changes the book reads it through {@link useRegistryReadOnly}.
 */
export function RegistryActingEnpProvider({
	actingEnpUserId,
	readOnly,
	children,
}: {
	actingEnpUserId?: string | null
	readOnly?: boolean
	children: React.ReactNode
}) {
	const value = actingEnpUserId?.trim() || undefined
	return (
		<RegistryActingEnpContext.Provider value={value}>
			<RegistryReadOnlyContext.Provider value={readOnly ?? Boolean(value)}>
				{children}
			</RegistryReadOnlyContext.Provider>
		</RegistryActingEnpContext.Provider>
	)
}

/** True when the viewer may only look at the notarial book (secretaries). */
export function useRegistryReadOnly(): boolean {
	return React.useContext(RegistryReadOnlyContext)
}

export function useRegistryActingEnpUserId(): string | undefined {
	return React.useContext(RegistryActingEnpContext)
}

/** Spread into registry request bodies / query inputs. */
export function useRegistryActingScopeInput(): { actingEnpUserId?: string } {
	const actingEnpUserId = useRegistryActingEnpUserId()
	return actingEnpUserId ? { actingEnpUserId } : {}
}
