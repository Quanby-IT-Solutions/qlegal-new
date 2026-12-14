import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/features/documents/domain/document_source.dart';

/// VD-29 B — the upload options: a bottom sheet with exactly two rows, "Take a photo" and
/// "Choose from files", and no title or helper text. Answers the chosen source, or null.
Future<DocumentSource?> showUploadOptionsSheet(BuildContext context) {
  return showModalBottomSheet<DocumentSource>(
    context: context,
    useRootNavigator: true,
    backgroundColor: AppPalette.white,
    barrierColor: Colors.black.withValues(alpha: 0.55),
    shape: const RoundedRectangleBorder(
      borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
    ),
    builder: (BuildContext sheetContext) => const UploadOptionsSheet(),
  );
}

class UploadOptionsSheet extends StatelessWidget {
  const UploadOptionsSheet({super.key});

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    return SafeArea(
      top: false,
      child: Padding(
        key: const Key('upload-options-sheet'),
        padding: const EdgeInsets.fromLTRB(20, 10, 20, 32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: <Widget>[
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: AppSemanticColors.borderSubtle,
                borderRadius: BorderRadius.circular(2),
              ),
            ),
            const SizedBox(height: 20),
            _UploadOptionRow(
              key: const Key('upload-option-camera'),
              icon: Icons.photo_camera_outlined,
              label: l10n.uploadOptionTakePhoto,
              onTap: () => Navigator.of(context).pop(DocumentSource.photos),
            ),
            const SizedBox(height: 12),
            _UploadOptionRow(
              key: const Key('upload-option-files'),
              icon: Icons.folder_outlined,
              label: l10n.uploadOptionChooseFiles,
              onTap: () => Navigator.of(context).pop(DocumentSource.deviceFile),
            ),
          ],
        ),
      ),
    );
  }
}

class _UploadOptionRow extends StatelessWidget {
  const _UploadOptionRow({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Material(
      color: const Color(0xFFF2F4F7),
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: onTap,
        child: SizedBox(
          height: 64,
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: 12),
            child: Row(
              children: <Widget>[
                Container(
                  width: 48,
                  height: 48,
                  decoration: BoxDecoration(
                    color: theme.colorScheme.primary,
                    shape: BoxShape.circle,
                  ),
                  child: Icon(icon, color: AppPalette.white),
                ),
                const SizedBox(width: 14),
                Expanded(
                  child: Text(
                    label,
                    style: theme.textTheme.titleMedium?.copyWith(
                      fontSize: 17,
                      color: AppPalette.navy,
                    ),
                  ),
                ),
                const Icon(Icons.chevron_right, color: AppPalette.darkGray),
              ],
            ),
          ),
        ),
      ),
    );
  }
}
