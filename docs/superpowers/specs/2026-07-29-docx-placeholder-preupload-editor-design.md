# DOCX Placeholder Pre-Upload Editor Design

## Goal

ENPs must be able to add placeholder tokens to uploaded DOCX templates inside the platform before creating a custom legal form or replacing a built-in template.

## Scope

This feature applies to:

- `Create New Legal Form`
- `Replace template`

It does not replace Microsoft Word or provide pixel-perfect DOCX layout editing. The first version provides a controlled in-platform preparation step that extracts document text, lets the ENP add placeholder tokens, creates an edited DOCX file, uploads that edited file, and lets the existing backend validation/configuration flow detect and configure the placeholders.

## User Flow

1. ENP selects a `.docx` file in either upload flow.
2. A "Prepare DOCX Placeholders" dialog opens before the file is uploaded.
3. The dialog extracts readable text from the DOCX and displays it in an editable text area.
4. The ENP can insert placeholder tokens using a small form for placeholder keys, for example `client_name`.
5. The editor shows the detected placeholders currently present in the editable text.
6. The ENP confirms preparation.
7. The platform generates an edited `.docx` file from the prepared text and uploads that file.
8. Backend validation detects placeholders, creates default field rows, and opens the existing field configuration dialog.

## Architecture

The frontend owns the pre-upload preparation step. It uses existing browser-side DOCX text extraction through `mammoth` and a small local DOCX generator for the edited upload. The backend remains the source of truth for placeholder validation and field creation, so no schema or contract changes are required.

The preparation dialog is a reusable component used by both upload flows. Each parent dialog stores the prepared `File` and only calls `uploadLegalTemplateFile` after the ENP confirms the editor.

## Components

### `features/legal-templates/lib/docx-placeholder-editor.ts`

Responsibilities:

- Extract raw text from a DOCX `File`.
- Detect placeholder keys using the same token shape as the backend: `{{placeholder_key}}`.
- Validate new placeholder keys with the same allowed key pattern: letters, numbers, underscores, starting with a letter.
- Generate a simple DOCX file containing the prepared text paragraphs.

The generated DOCX intentionally prioritizes upload compatibility and placeholder preservation over preserving original layout.

### `features/legal-templates/components/docx-placeholder-prep-dialog.tsx`

Responsibilities:

- Show the selected file name.
- Display extracted text in a textarea.
- Provide a placeholder key input and "Insert placeholder" action.
- List detected placeholder tokens.
- Confirm or cancel preparation.
- Return a prepared `File` to the parent.

### Upload Flow Integration

`legal-form-create-dialog.tsx` and `legal-template-replace-button.tsx` should:

- Open the preparation dialog after a DOCX is selected.
- Store the prepared file.
- Disable submission until the file has been prepared.
- Upload the prepared file, not the originally selected file.

## Error Handling

- Non-DOCX files remain rejected before preparation.
- If DOCX text extraction fails, show an error and do not allow upload.
- If the ENP confirms without placeholders, show an error and keep the editor open.
- If edited DOCX generation fails, show an error and do not upload.
- Backend validation still handles malformed output or unsupported placeholder counts.

## Testing

Add focused Vitest coverage for:

- Placeholder key validation and detection.
- Generating an edited DOCX `File` with inserted placeholder text.
- Create custom legal form uploads the prepared file after the prep dialog.
- Replace built-in template uploads the prepared file after the prep dialog.
- Submission stays blocked when a DOCX has not been prepared.

## Constraints

- Use `pnpm`.
- Keep code inside `apps/web/features/legal-templates`.
- Do not add database schema or contract changes for this first version.
- Do not create barrel files in `apps/`.
- Co-locate types with implementation.
- Keep the existing backend validation and field configuration flow as the source of truth.
