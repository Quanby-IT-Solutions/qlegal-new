export {
	createAuth,
	getAuth,
	getAuthForRequest,
	getAuthForBaseURL,
	clearAuthCache,
	authEnv,
	AUTH_BASE_PATH,
	resolveAllTrustedOrigins,
	resolveBetterAuthBaseURLForRequest,
	ensureBrowserOriginOnProxiedRequest,
	isDevPrivateLanWebOrigin,
	parsePublicOriginFromRequest,
	canonicalizeDevPublicOrigin,
	type Session as AuthSession,
} from "./config.js"
export type { Session, User, Account, Verification } from "better-auth/types"
