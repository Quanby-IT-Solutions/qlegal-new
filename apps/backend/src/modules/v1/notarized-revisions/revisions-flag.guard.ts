import { Injectable, NotFoundException, type CanActivate } from "@nestjs/common"

import { isDocumentRevisionsEnabled } from "./lib/revision-flags"

/**
 * QSIGN_DOCUMENT_REVISIONS_ENABLED: off answers 404 before the session or role is even read, so
 * the feature is invisible on a deployment that has not turned it on (blue/green safe).
 */
@Injectable()
export class DocumentRevisionsFlagGuard implements CanActivate {
	canActivate(): boolean {
		if (!isDocumentRevisionsEnabled()) throw new NotFoundException()
		return true
	}
}
