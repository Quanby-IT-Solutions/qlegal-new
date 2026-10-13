export {
	createAuth,
	getAuth,
	getAuthForOrigin,
	authEnv,
	AUTH_BASE_PATH,
	normalizeTrustedOrigins,
	resolveBetterAuthBaseURL,
	resolveRequestAuthOrigin,
	setAuthLifecycleHandlers,
	clearAuthLifecycleHandlers,
	notifyAuthenticatedAccess,
	notifyMfaChallengeRequired,
	notifyPasswordResetEmail,
	type AuthLifecycleHandlers,
	type AuthUserCreatedPayload,
	type AuthPasswordResetEmailPayload,
	type AuthEmailSignUpPayload,
	type HeadersLike,
	SIGNUP_SOURCE_HEADER,
	type Session as AuthSession,
} from "./config.js"
export {
	DEFAULT_PLATFORM_ID,
	NOTARIO_PLATFORM_ID,
	PLATFORM_ID_COOKIE_NAME,
	PLATFORM_ID_HEADER,
	resolvePlatformIdFromHeaders,
	runWithAuthPlatformContext,
	setCurrentAuthPlatformContext,
} from "./platform-context.js"
export type { Session, User, Account, Verification } from "better-auth/types"
export {
	CLIENT_KIND_HEADER,
	CLIENT_KIND_MOBILE,
	isMobileEmailSignUp,
	resolveNewUserEmailVerified,
} from "./email-verified-policy.js"
export { syncGlobalProfileEmailVerified } from "./global-profile.js"
