/**
 * @repo/contracts
 * Shared oRPC contracts for type-safe API communication
 */

// Export version contracts and types
export * from "./contracts.js"

// Re-export useful types from @orpc packages for convenience
export type { ContractRouter } from "@orpc/contract"

// Commonly used inferred DTOs for web + services
export type {
	Appointment,
	AppointmentAttachment,
	CreateAppointment,
	DirectorySearchInput,
	NotaryDirectoryEntry,
	ResolvedBookingInvite,
} from "./modules/v1/appointments/appointments.schema.js"
export { DirectorySearchSchema } from "./modules/v1/appointments/appointments.schema.js"
export type { Conversation, Message, SendMessage } from "./modules/v1/messages/messages.schema.js"
export type {
	JoinTokenPayload,
	LobbyCheckResult,
	NotarialSession,
	SessionChatMessage,
	SessionStatus,
} from "./modules/v1/sessions/sessions.schema.js"
export type {
	QuicksignErrorCode,
	QuicksignProject,
} from "./modules/v1/quicksign/quicksign.schema.js"
export type {
	BulkScSyncResult,
	CreateRegistryAct,
	FinalizeSessionDraftInput,
	RegistryAct,
} from "./modules/v1/registry/registry.schema.js"
export type {
	BootstrapRole,
	UpdateProfile,
	UserProfile,
} from "./modules/v1/auth-profile/auth-profile.schema.js"
export type {
	HypervergeSdkCallbackInput,
	OnboardingProgress,
	StartHypervergeAttemptResponse,
} from "./modules/v1/onboarding/onboarding.schema.js"
