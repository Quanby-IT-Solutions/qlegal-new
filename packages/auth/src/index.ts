export {
	createAuth,
	getAuth,
	authEnv,
	AUTH_BASE_PATH,
	setAuthLifecycleHandlers,
	clearAuthLifecycleHandlers,
	notifyAuthenticatedAccess,
	type AuthLifecycleHandlers,
	type AuthUserCreatedPayload,
	type Session as AuthSession,
} from "./config.js"
export type { Session, User, Account, Verification } from "better-auth/types"
