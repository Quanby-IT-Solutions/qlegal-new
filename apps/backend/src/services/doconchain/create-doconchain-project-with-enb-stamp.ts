import type { RegistryService } from "@/modules/v1/registry/registry.service"

import type { DoconchainProjectProvisionService } from "./doconchain-project-provision.service"

type CreateProjectArgs = Parameters<
	DoconchainProjectProvisionService["createProjectUuidFromPdfFile"]
>[0]

export async function createDoconchainProjectWithEnbStamp(
	registry: RegistryService,
	provision: DoconchainProjectProvisionService,
	args: CreateProjectArgs & {
		appointmentId?: string | null
		signingMode?: "live" | "pre_signed" | null
		/** Already-inserted quicksign_projects row id, if known — passed through for the Adobe Sign post-sign redirect URL. */
		quicksignProjectId?: string | null
	}
) {
	const signingMode = args.signingMode ?? (args.stampLayout === "presigned" ? "pre_signed" : "live")

	const stamp = await registry.resolveNotarialBookStampForDoconchain({
		enpUserId: args.enpUserId,
		fileObjectId: args.fileObjectId,
		appointmentId: args.appointmentId,
		documentTitle: args.documentName,
		signingMode,
	})

	const result = await provision.createProjectUuidFromPdfFile({
		...args,
		notarialBook: stamp?.notarialBook,
		entryNumber: stamp?.entryNumber,
	})

	if (stamp && result.uuid) {
		await registry.attachDoconchainProjectToRegistryAct({
			enpUserId: args.enpUserId,
			fileObjectId: args.fileObjectId,
			doconchainProjectUuid: result.uuid,
			appointmentId: args.appointmentId,
			signingMode,
		})
	}

	return result
}
