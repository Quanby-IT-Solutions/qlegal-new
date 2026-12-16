export {
	createAuth,
	getAuth,
	authEnv,
	AUTH_BASE_PATH,
	setAuthLifecycleHandlers,
	clearAuthLifecycleHandlers,
	notifyAuthenticatedAccess,
	notifyMfaChallengeRequired,
	notifyPasswordResetEmail,
	type AuthLifecycleHandlers,
	type AuthUserCreatedPayload,
	type AuthPasswordResetEmailPayload,
	type AuthEmailSignUpPayload,
	SIGNUP_SOURCE_HEADER,
	type Session as AuthSession,
} from "./config.js"
export type { Session, User, Account, Verification } from "better-auth/types"

export {
	JUANNOTARYO_SIGNUP_CHANNEL,
	PRC_SIGNUP_CHANNEL,
	DFA_SIGNUP_CHANNEL,
	SIGNUP_CHANNEL_HEADER,
	signupChannelFromRequest,
	type SignupChannel,
} from "./signup-channel.js"

export { claimPendingSubOrgAdminInvite } from "./claim-pending-sub-org-admin.js"

export type { AuthGoogleSignUpPayload } from "./google-signup.js"

export {
	appleTrustedOrigins,
	buildAppleProviderConfig,
	resolveAppleOAuthCredentials,
	revokeAppleToken,
	exchangeAppleAuthorizationCode,
	APPLE_APP_BUNDLE_IDENTIFIER,
	type AppleCodeExchangeResult,
	type AppleOAuthCredentials,
	type AppleRevokeResult,
} from "./apple-oauth.js"
