import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// A title prompt on the FORM RULE (white, outlined field, label above). Returns the trimmed
/// text, or null when cancelled.
Future<String?> showTitleDialog(
  BuildContext context, {
  required String heading,
  String? body,
  required String confirmLabel,
  String initial = '',
  int maxLength = 160,
  String label = TemplatesStrings.nameLabel,
}) => showDialog<String>(
  context: context,
  useRootNavigator: true,
  builder: (BuildContext c) => _TitleDialog(
    heading: heading,
    body: body,
    confirmLabel: confirmLabel,
    initial: initial,
    maxLength: maxLength,
    label: label,
  ),
);

class _TitleDialog extends StatefulWidget {
  const _TitleDialog({
    required this.heading,
    required this.body,
    required this.confirmLabel,
    required this.initial,
    required this.maxLength,
    required this.label,
  });
  final String heading;
  final String? body;
  final String confirmLabel;
  final String initial;
  final int maxLength;
  final String label;

  @override
  State<_TitleDialog> createState() => _TitleDialogState();
}

class _TitleDialogState extends State<_TitleDialog> {
  late final TextEditingController _c = TextEditingController(
    text: widget.initial,
  );
  String? _error;

  @override
  void dispose() {
    _c.dispose();
    super.dispose();
  }

  void _submit() {
    final String v = _c.text.trim();
    if (v.isEmpty) {
      setState(() => _error = TemplatesStrings.nameRequired);
      return;
    }
    Navigator.of(context).pop(v);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return AlertDialog(
      backgroundColor: theme.colorScheme.surface,
      title: Text(widget.heading),
      content: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          if (widget.body != null) ...<Widget>[
            Text(widget.body!),
            const SizedBox(height: AppSpacing.md),
          ],
          QFormField(
            label: widget.label,
            required: true,
            error: _error,
            child: TextField(
              key: const Key('tpl-title-input'),
              controller: _c,
              autofocus: true,
              maxLength: widget.maxLength,
              textInputAction: TextInputAction.done,
              onSubmitted: (_) => _submit(),
              onChanged: (_) {
                if (_error != null) setState(() => _error = null);
              },
              decoration: QFormField.decoration(
                context,
                hasError: _error != null,
              ).copyWith(counterText: ''),
            ),
          ),
        ],
      ),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(context).pop(),
          child: const Text(TemplatesStrings.cancel),
        ),
        FilledButton(
          key: const Key('tpl-title-confirm'),
          onPressed: _submit,
          child: Text(widget.confirmLabel),
        ),
      ],
    );
  }
}

/// A destructive or plain yes/no. True when confirmed.
Future<bool> confirmDialog(
  BuildContext context, {
  required String title,
  required String body,
  required String confirmLabel,
  bool destructive = false,
  String cancelLabel = TemplatesStrings.cancel,
}) async {
  final bool? ok = await showDialog<bool>(
    context: context,
    useRootNavigator: true,
    builder: (BuildContext c) => AlertDialog(
      title: Text(title),
      content: Text(body),
      actions: <Widget>[
        TextButton(
          onPressed: () => Navigator.of(c).pop(false),
          child: Text(cancelLabel),
        ),
        FilledButton(
          key: const Key('tpl-confirm'),
          style: destructive
              ? FilledButton.styleFrom(
                  backgroundColor: AppSurfaces.formError,
                  foregroundColor: Colors.white,
                )
              : null,
          onPressed: () => Navigator.of(c).pop(true),
          child: Text(confirmLabel),
        ),
      ],
    ),
  );
  return ok ?? false;
}

/// Round 48 dp grey header button (spec §1 "Round button").
class TemplatesRoundButton extends StatelessWidget {
  const TemplatesRoundButton({
    super.key,
    required this.icon,
    required this.tooltip,
    required this.onPressed,
  });
  final IconData icon;
  final String tooltip;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => IconButton.filledTonal(
    tooltip: tooltip,
    onPressed: onPressed,
    style: IconButton.styleFrom(
      backgroundColor: Theme.of(context).colorScheme.surfaceContainer,
      foregroundColor: AppPalette.navy,
      minimumSize: const Size.square(AppSizing.minTouchTarget),
    ),
    icon: Icon(icon),
  );
}
