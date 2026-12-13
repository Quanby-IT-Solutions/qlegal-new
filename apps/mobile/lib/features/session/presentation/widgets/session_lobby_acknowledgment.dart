import 'package:flutter/material.dart';

import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/widgets/session_lobby_sections.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Web's "Notarial acknowledgment" row of the "Ready to join" card: a two-line preview
/// that opens to the full statement, and the box that has to be ticked before entry.
/// The notary may reword theirs, so it opens in a field.
class SessionLobbyAcknowledgment extends StatefulWidget {
  const SessionLobbyAcknowledgment({
    super.key,
    required this.statement,
    required this.acknowledged,
    required this.onChanged,
    this.editor,
    this.locked = false,
  });

  final String statement;
  final bool acknowledged;
  final ValueChanged<bool> onChanged;

  /// Set for the notary, who files their own wording.
  final TextEditingController? editor;

  /// Already filed: nothing left to change.
  final bool locked;

  @override
  State<SessionLobbyAcknowledgment> createState() =>
      _SessionLobbyAcknowledgmentState();
}

class _SessionLobbyAcknowledgmentState
    extends State<SessionLobbyAcknowledgment> {
  bool _expanded = false;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final TextEditingController? editor = widget.locked ? null : widget.editor;
    return LobbyRow(
      key: const Key('lobby-attestation-row'),
      state: widget.acknowledged ? CheckState.passed : CheckState.unknown,
      title: 'Notarial acknowledgment',
      children: <Widget>[
        const SizedBox(height: AppSpacing.xxs),
        if (editor != null)
          QTextField(
            label: 'Statement',
            controller: editor,
            minLines: 3,
            maxLines: 8,
          )
        else ...<Widget>[
          Text(
            widget.statement,
            maxLines: _expanded ? null : 2,
            overflow: _expanded ? null : TextOverflow.ellipsis,
            style: theme.textTheme.bodySmall?.copyWith(
              color: theme.colorScheme.onSurfaceVariant,
            ),
          ),
          QTapTarget(
            child: TextButton(
              onPressed: () => setState(() => _expanded = !_expanded),
              child: Text(
                _expanded ? 'Hide full statement' : 'Show full statement',
              ),
            ),
          ),
        ],
        CheckboxListTile(
          key: const Key('lobby-attestation-check'),
          value: widget.acknowledged,
          onChanged: widget.locked
              ? null
              : (bool? value) => widget.onChanged(value ?? false),
          contentPadding: EdgeInsets.zero,
          controlAffinity: ListTileControlAffinity.leading,
          title: Text(
            'I have read and acknowledge the foregoing statement.',
            style: theme.textTheme.titleSmall,
          ),
        ),
      ],
    );
  }
}
