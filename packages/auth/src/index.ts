export {
	createAuth,
	getAuth,
	authEnv,
	AUTH_BASE_PATH,
	setAuthLifecycleHandlers,
	clearAuthLifecycleHandlers,
	notifyAuthenticatedAccess,
	notifyPasswordResetEmail,
	type AuthLifecycleHandlers,
	type AuthUserCreatedPayload,
	type AuthPasswordResetEmailPayload,
	type AuthEmailSignUpPayload,
	SIGNUP_SOURCE_HEADER,
	type Session as AuthSession,
} from "./config.js"
export {
	DEFAULT_PLATFORM_ID,
	NOTARIO_PLATFORM_ID,
	PLATFORM_ID_COOKIE_NAME,
	PLATFORM_ID_HEADER,
	resolvePlatformIdFromHeaders,
} from "./platform-context.js"
export type { Session, User, Account, Verification } from "better-auth/types"
