"use client"

import * as React from "react"

const AuthIntroContext = React.createContext(false)

export function AuthIntroProvider({
	enabled,
	children,
}: {
	enabled: boolean
	children: React.ReactNode
}) {
	return <AuthIntroContext.Provider value={enabled}>{children}</AuthIntroContext.Provider>
}

export function useAuthIntro() {
	return React.useContext(AuthIntroContext)
}

export function authIntroDelay(delay: string): React.CSSProperties {
	return { "--auth-intro-delay": delay } as React.CSSProperties
}