import 'package:flutter/material.dart';

import 'package:mobile/core/analytics/analytics.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/help/data/support_tickets.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Leave a message for support (WIR-4, FR-SUP-01).
///
/// The escalation for a user who cannot ring during opening hours — which until now left
/// them with the hotline and nothing else.
class SupportTicketScreen extends StatefulWidget {
  const SupportTicketScreen({
    super.key,
    required this.draft,
    required this.onChanged,
    required this.onSend,
    required this.onBack,
    this.receipt,
    this.isSending = false,
    this.hasFailed = false,
    this.showValidation = false,
  });

  final SupportTicketDraft draft;
  final ValueChanged<SupportTicketDraft> onChanged;
  final VoidCallback onSend;
  final VoidCallback onBack;

  /// Set once the server has accepted the message.
  final SupportTicketReceipt? receipt;

  final bool isSending;
  final bool hasFailed;

  /// Whether to show field errors. False until the user has tried to send, so a form does
  /// not scold someone for not having filled it in yet.
  final bool showValidation;

  @override
  State<SupportTicketScreen> createState() => _SupportTicketScreenState();
}

class _SupportTicketScreenState extends State<SupportTicketScreen> {
  late final TextEditingController _name;
  late final TextEditingController _email;
  late final TextEditingController _subject;
  late final TextEditingController _concern;

  @override
  void initState() {
    super.initState();
    // Seeded from the draft once. The draft is the source of truth for *validity*; the
    // controllers own the text, and rebuilding them from the draft on every change would
    // move the caret to the end mid-word.
    _name = TextEditingController(text: widget.draft.name);
    _email = TextEditingController(text: widget.draft.email);
    _subject = TextEditingController(text: widget.draft.subject);
    _concern = TextEditingController(text: widget.draft.concern);
  }

  /// The draft as the fields hold it now, keeping the caller's help topic.
  ///
  /// **Built from all four controllers, never from [SupportTicketScreen.draft]**
  /// (MQA-13 V). The callers store each change without rebuilding this screen, so
  /// `widget.draft` stays the one it was built with, and `draft.copyWith(email: v)` threw
  /// away the name typed a moment before. Signed in it never showed, because name and
  /// email arrive prefilled and only the concern is typed; signed out, every field is
  /// typed, and the form could never pass its own validation.
  SupportTicketDraft _fromFields() => SupportTicketDraft(
    name: _name.text,
    email: _email.text,
    subject: _subject.text,
    concern: _concern.text,
    helpTopic: widget.draft.helpTopic,
  );

  @override
  void dispose() {
    _name.dispose();
    _email.dispose();
    _subject.dispose();
    _concern.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final SupportTicketDraft draft = _fromFields();
    final SupportTicketReceipt? sent = widget.receipt;
    final bool isSending = widget.isSending;
    final bool hasFailed = widget.hasFailed;
    final bool showValidation = widget.showValidation;
    void onChanged(SupportTicketDraft _) => widget.onChanged(_fromFields());

    return QAnalyticsStep(
      flow: 'help',
      step: 'support_ticket',
      index: 1,
      count: 1,
      child: Material(
        type: MaterialType.transparency,
        child: SafeArea(
          bottom: false,
          child: SingleChildScrollView(
            padding: AppLayout.pagePadding,
            // DES-22 (`WN-242`).
            child: QReadableWidth(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: <Widget>[
                  QBackControl(
                    label: l10n.commonBack,
                    onPressed: widget.onBack,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Semantics(
                    header: true,
                    child: Text(
                      l10n.supTicketTitle,
                      style: theme.textTheme.headlineMedium,
                    ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(l10n.supTicketBody, style: theme.textTheme.bodyMedium),
                  const SizedBox(height: AppSpacing.md),

                  // The receipt replaces the form once it exists: leaving the form beneath a
                  // confirmation invites a second send, and two tickets for one problem is
                  // work for the person trying to help.
                  if (sent != null) ...<Widget>[
                    Semantics(
                      liveRegion: true,
                      child: QCard(
                        tone: QCardTone.tinted,
                        semanticLabel:
                            '${l10n.supTicketSentTitle}. '
                            '${l10n.supTicketReference(sent.reference)}',
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: <Widget>[
                            Text(
                              l10n.supTicketSentTitle,
                              style: theme.textTheme.titleMedium?.copyWith(
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                            const SizedBox(height: AppSpacing.xxs),
                            // Selectable: a reference someone has to quote back is one they
                            // need to copy, not retype from a screenshot.
                            SelectableText(
                              l10n.supTicketReference(sent.reference),
                              style: theme.textTheme.bodyMedium,
                            ),
                          ],
                        ),
                      ),
                    ),
                  ] else ...<Widget>[
                    if (hasFailed) ...<Widget>[
                      Semantics(
                        liveRegion: true,
                        child: QGuidanceSlot(
                          title: l10n.supTicketFailedTitle,
                          // The load-bearing sentence: the message is still here. That is
                          // what a person fears when a form fails.
                          message: l10n.supTicketFailedBody,
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    QTextField(
                      label: l10n.supTicketName,
                      controller: _name,
                      onChanged: (String v) =>
                          onChanged(draft.copyWith(name: v)),
                      errorText: showValidation && !draft.hasName
                          ? l10n.supTicketNameRequired
                          : null,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QTextField(
                      label: l10n.supTicketEmail,
                      controller: _email,
                      keyboardType: TextInputType.emailAddress,
                      autocorrect: false,
                      onChanged: (String v) =>
                          onChanged(draft.copyWith(email: v)),
                      errorText: showValidation && !draft.hasEmail
                          ? l10n.supTicketEmailRequired
                          : null,
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QTextField(
                      label: l10n.supTicketSubject,
                      controller: _subject,
                      onChanged: (String v) =>
                          onChanged(draft.copyWith(subject: v)),
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    QTextField(
                      label: l10n.supTicketConcern,
                      controller: _concern,
                      maxLines: 5,
                      onChanged: (String v) =>
                          onChanged(draft.copyWith(concern: v)),
                      errorText: showValidation && !draft.hasConcern
                          ? l10n.supTicketConcernRequired
                          : null,
                    ),
                    const SizedBox(height: AppSpacing.lg),
                    QButton.primary(
                      label: hasFailed
                          ? l10n.supTicketRetry
                          : l10n.supTicketSend,
                      // Retry is the user's tap, never automatic: `NetworkPolicy` refuses to
                      // auto-retry a write, and a support message sent twice is two tickets.
                      onPressed: isSending ? null : widget.onSend,
                      disabledReason: isSending ? l10n.supTicketSending : null,
                      isLoading: isSending,
                      loadingLabel: l10n.supTicketSending,
                      analyticsAction: 'support_ticket_send',
                    ),
                  ],
                  const SizedBox(height: AppSpacing.xl),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
