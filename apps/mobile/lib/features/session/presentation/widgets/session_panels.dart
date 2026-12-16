import 'dart:ui' show ImageFilter;

import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/presentation/widgets/session_document_queue.dart';
import 'package:mobile/features/session/presentation/widgets/session_sheet_chrome.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Someone in the call, as the People panel lists them.
class SessionPerson {
  const SessionPerson({
    required this.name,
    this.isYou = false,
    this.isNotary = false,
    this.isMuted = false,
  });

  final String name;
  final bool isYou;
  final bool isNotary;
  final bool isMuted;
}

/// Web's docked sheet: a blurred backdrop over the meeting and a panel rising from the
/// tab bar, which stays usable underneath. Tapping the backdrop closes it.
class SessionDockedPanel extends StatelessWidget {
  const SessionDockedPanel({
    super.key,
    required this.onClose,
    required this.child,
  });

  final VoidCallback onClose;
  final Widget child;

  static const double _heightFactor = 0.85;

  @override
  Widget build(BuildContext context) => Stack(
    children: <Widget>[
      Positioned.fill(
        child: ExcludeSemantics(
          child: GestureDetector(
            behavior: HitTestBehavior.opaque,
            onTap: onClose,
            child: BackdropFilter(
              filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
              child: ColoredBox(
                color: Theme.of(
                  context,
                ).colorScheme.scrim.withValues(alpha: 0.45),
              ),
            ),
          ),
        ),
      ),
      Positioned.fill(
        child: Align(
          alignment: Alignment.bottomCenter,
          child: FractionallySizedBox(
            heightFactor: _heightFactor,
            widthFactor: 1,
            child: child,
          ),
        ),
      ),
    ],
  );
}

/// The surface, handle, icon chip, title and close that People and More share.
class SessionPanelFrame extends StatelessWidget {
  const SessionPanelFrame({
    super.key,
    required this.icon,
    required this.title,
    required this.onClose,
    required this.children,
  });

  final String icon;
  final String title;
  final VoidCallback onClose;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Material(
    color: Theme.of(context).colorScheme.surfaceContainerLowest,
    clipBehavior: Clip.antiAlias,
    borderRadius: const BorderRadius.vertical(
      top: Radius.circular(AppRadius.sheet),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: <Widget>[
        GestureDetector(
          behavior: HitTestBehavior.opaque,
          onVerticalDragEnd: (DragEndDetails d) {
            if ((d.primaryVelocity ?? 0) > 0) onClose();
          },
          child: SessionSheetHeader(
            icon: icon,
            title: title,
            onClose: onClose,
            closeTooltip: MaterialLocalizations.of(context).closeButtonTooltip,
          ),
        ),
        Expanded(
          child: ListView(
            padding: const EdgeInsets.all(AppSpacing.md),
            children: children,
          ),
        ),
      ],
    ),
  );
}

/// The session's documents and where each one stands (web's Documents panel).
class SessionDocumentsPanel extends StatelessWidget {
  const SessionDocumentsPanel({
    super.key,
    required this.documents,
    required this.onClose,
    this.onView,
  });

  final List<SessionDocumentRow> documents;
  final VoidCallback onClose;

  /// Reads the current document. Null until there is a sealed copy to read.
  final VoidCallback? onView;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return SessionPanelFrame(
      icon: QIcons.documents,
      title: 'Documents',
      onClose: onClose,
      children: <Widget>[
        Text(
          documents.length == 1
              ? '1 document'
              : '${documents.length} documents',
          style: theme.textTheme.bodySmall,
        ),
        if (documents.isNotEmpty) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QSoftGroup(
            dividerInset: 16,
            children: <Widget>[
              for (final SessionDocumentRow row in documents)
                ListTile(
                  key: Key('session-panel-document-${row.position}'),
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                  ),
                  selected: row.isCurrent && documents.length > 1,
                  title: Text(row.titleOf(l10n)),
                  subtitle: switch (row.state.labelOf(l10n)) {
                    final String label => Text(label),
                    null => null,
                  },
                  onTap: row.onOpen,
                ),
            ],
          ),
        ],
        if (onView != null)
          QButton.secondary(
            key: const Key('session-panel-view-document'),
            label: l10n.delViewDocument,
            onPressed: onView,
            analyticsAction: 'session_read_document',
          ),
      ],
    );
  }
}

/// Who is in the call (web's People panel).
class SessionPeoplePanel extends StatelessWidget {
  const SessionPeoplePanel({
    super.key,
    required this.people,
    required this.onClose,
  });

  final List<SessionPerson> people;
  final VoidCallback onClose;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return SessionPanelFrame(
      icon: QIcons.profile,
      title: 'People',
      onClose: onClose,
      children: <Widget>[
        if (people.isEmpty)
          Text('No one is connected yet.', style: theme.textTheme.bodyMedium)
        else
          QSoftGroup(
            dividerInset: 72,
            children: <Widget>[
              for (final SessionPerson person in people)
                ListTile(
                  contentPadding: const EdgeInsets.symmetric(
                    horizontal: AppSpacing.md,
                  ),
                  leading: CircleAvatar(
                    backgroundColor: theme.colorScheme.primaryContainer,
                    foregroundColor: theme.colorScheme.onPrimaryContainer,
                    child: Text(
                      person.name.trim().isEmpty
                          ? '?'
                          : person.name.trim().characters.first.toUpperCase(),
                    ),
                  ),
                  title: Text(
                    person.isYou ? '${person.name} (you)' : person.name,
                  ),
                  subtitle: Text(
                    <String>[
                      person.isNotary
                          ? 'ENP · Notary'
                          : person.isYou
                          ? 'You'
                          : 'Connected',
                      if (person.isMuted) 'Muted',
                    ].join(' · '),
                  ),
                ),
            ],
          ),
      ],
    );
  }
}

/// What web keeps under More: this device's extras, the meeting, and leaving it.
class SessionMorePanel extends StatelessWidget {
  const SessionMorePanel({
    super.key,
    required this.onClose,
    required this.meetingTitle,
    required this.roleLabel,
    required this.isSpeakerOn,
    required this.onSpeaker,
    required this.onHelp,
    this.onLeaveMeeting,
    this.sections = const <Widget>[],
  });

  final VoidCallback onClose;
  final String? meetingTitle;
  final String roleLabel;
  final bool isSpeakerOn;
  final VoidCallback onSpeaker;
  final VoidCallback onHelp;

  /// Web's session time, signing, payment, recordings and cancel blocks.
  final List<Widget> sections;

  /// The host's way out without ending. Null for everyone else, whose bar says Leave.
  final VoidCallback? onLeaveMeeting;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    Widget heading(String text) => Padding(
      padding: const EdgeInsets.only(top: AppSpacing.md, bottom: AppSpacing.xs),
      child: Semantics(
        header: true,
        child: Text(text, style: theme.textTheme.titleSmall),
      ),
    );
    return SessionPanelFrame(
      icon: QIcons.information,
      title: 'More',
      onClose: onClose,
      children: <Widget>[
        ...sections,
        heading('This device'),
        QSoftGroup(
          dividerInset: 16,
          children: <Widget>[
            SwitchListTile(
              key: const Key('session-control-speaker'),
              contentPadding: const EdgeInsets.symmetric(
                horizontal: AppSpacing.md,
              ),
              title: Text(l10n.vidControlSpeaker),
              value: isSpeakerOn,
              onChanged: (_) => onSpeaker(),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                AppSpacing.xs,
                AppSpacing.md,
                AppSpacing.md,
              ),
              child: QButton.secondary(
                key: const Key('session-control-help'),
                label: l10n.vidControlHelp,
                onPressed: onHelp,
                analyticsAction: 'session_help',
              ),
            ),
          ],
        ),
        heading('Meeting info'),
        QSoftCard(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              if (meetingTitle case final String title)
                Text(title, style: theme.textTheme.bodyMedium),
              Text('Your role: $roleLabel', style: theme.textTheme.bodyMedium),
            ],
          ),
        ),
        if (onLeaveMeeting != null) ...<Widget>[
          heading('Danger zone'),
          QSoftCard(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: <Widget>[
                Text(
                  'End stays on the red button.',
                  style: theme.textTheme.bodySmall,
                ),
                const SizedBox(height: AppSpacing.xs),
                QButton.destructive(
                  key: const Key('session-more-leave'),
                  label: 'Leave meeting',
                  onPressed: onLeaveMeeting,
                ),
              ],
            ),
          ),
        ],
      ],
    );
  }
}
