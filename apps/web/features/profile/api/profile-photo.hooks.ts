import { useMutation, useQueryClient } from "@tanstack/react-query"

import type { SessionBootstrap, UserProfile } from "@repo/contracts"

import { env } from "@/env"
import { orpc } from "@/services/orpc/client"

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- oRPC OpenAPI client vs NestedClient inference gap
const api = orpc as any

export const PROFILE_PHOTO_MAX_BYTES = 5 * 1024 * 1024
export const PROFILE_PHOTO_ACCEPT = "image/png,image/jpeg,image/webp"
const PROFILE_PHOTO_MIMES = new Set(PROFILE_PHOTO_ACCEPT.split(","))

export function validateProfilePhotoFile(file: File): string | null {
	if (!PROFILE_PHOTO_MIMES.has(file.type.toLowerCase())) {
		return "Photo must be a PNG, JPG, or WEBP image."
	}
	if (file.size <= 0) return "File is empty."
	if (file.size > PROFILE_PHOTO_MAX_BYTES) return "Photo must be 5MB or smaller."
	return null
}

function profilePhotosEndpoint(): string {
	return `${env.NEXT_PUBLIC_API_BASE_URL.replace(/\/$/, "")}/v1/profile-photos`
}

async function readErrorMessage(res: Response, fallback: string): Promise<string> {
	try {
		const body = (await res.json()) as { message?: unknown }
		if (typeof body.message === "string" && body.message.trim()) return body.message
	} catch {
		/* non-JSON error body */
	}
	return fallback
}

async function uploadProfilePhoto(file: File): Promise<{ avatarUrl: string }> {
	const error = validateProfilePhotoFile(file)
	if (error) throw new Error(error)

	const form = new FormData()
	form.append("file", file)
	const res = await fetch(profilePhotosEndpoint(), {
		method: "POST",
		body: form,
		credentials: "include",
	})
	if (!res.ok) {
		throw new Error(await readErrorMessage(res, `Upload failed (${res.status})`))
	}
	const data = (await res.json()) as { avatarUrl?: string }
	if (!data.avatarUrl) throw new Error("Upload succeeded but no photo URL was returned")
	return { avatarUrl: data.avatarUrl }
}

async function removeProfilePhoto(): Promise<void> {
	const res = await fetch(profilePhotosEndpoint(), {
		method: "DELETE",
		credentials: "include",
	})
	if (!res.ok) {
		throw new Error(await readErrorMessage(res, `Could not remove photo (${res.status})`))
	}
}

function useSyncAvatarIntoCaches() {
	const queryClient = useQueryClient()
	const meKey = api.authProfile.me.queryOptions({}).queryKey as unknown[]
	const bootstrapKey = api.authProfile.bootstrap.queryOptions({}).queryKey as unknown[]

	return (avatarUrl: string | null) => {
		queryClient.setQueryData<UserProfile>(meKey, prev => (prev ? { ...prev, avatarUrl } : prev))
		queryClient.setQueryData<SessionBootstrap>(bootstrapKey, prev =>
			prev ? { ...prev, avatarUrl } : prev
		)
		void queryClient.invalidateQueries({ queryKey: meKey })
		void queryClient.invalidateQueries({ queryKey: bootstrapKey })
	}
}

export function useUploadProfilePhotoMutation() {
	const syncAvatar = useSyncAvatarIntoCaches()
	return useMutation({
		mutationFn: uploadProfilePhoto,
		onSuccess: ({ avatarUrl }) => syncAvatar(avatarUrl),
	})
}

export function useRemoveProfilePhotoMutation() {
	const syncAvatar = useSyncAvatarIntoCaches()
	return useMutation({
		mutationFn: removeProfilePhoto,
		onSuccess: () => syncAvatar(null),
	})
}
