import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/session/data/enb_signing_client.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/presence_client.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_book_section.dart';
import 'package:mobile/features/session/presentation/ien_sign/ien_sign_controller.dart';
import 'package:mobile/features/session/presentation/widgets/enb_book_signing_sheet.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// The in-person sign page, drawn from [IenSignState] (IEN-2).
///
/// Pure: it owns no state and calls no client. Every tap is a callback, so the same screen
/// is exercised state by state in tests and the controller is tested without a widget.
class IenSignScreen extends StatelessWidget {
  const IenSignScreen({
    super.key,
    required this.state,
    required this.onBack,
    required this.onReload,
    required this.onTickStatement,
    required this.onStartLiveness,
    required this.onCheckLocation,
    required this.onContinue,
    required this.onSigningFinished,
    required this.onSigningClosed,
    required this.onCheckSigned,
    required this.onConfirmSigned,
    required this.onNotSigned,
    required this.onBookRetry,
    required this.onBookSign,
    required this.onBookSheetOpen,
    required this.onBookSheetClose,
    required this.onOpenSealed,
  });

  final IenSignState state;
  final VoidCallback onBack;
  final VoidCallback onReload;
  final ValueChanged<bool> onTickStatement;
  final VoidCallback onStartLiveness;
  final VoidCallback onCheckLocation;
  final VoidCallback onContinue;

  /// The QSIGN page finished and moved off itself (IEN-3). Not a claim of a signature.
  final VoidCallback onSigningFinished;
  final VoidCallback onSigningClosed;
  final VoidCallback onCheckSigned;

  /// The answers to "Did you finish signing?" ([IenSignState.askSigned]).
  final VoidCallback onConfirmSigned;
  final VoidCallback onNotSigned;

  /// The notarial book and the sealed PDF (IEN-4).
  final VoidCallback onBookRetry;
  final void Function(String requestId, QSignature? signature) onBookSign;
  final VoidCallback onBookSheetOpen;
  final VoidCallback onBookSheetClose;
  final VoidCallback onOpenSealed;

  @override
  Widget build(BuildContext context) {
    final AppL10n l10n = context.l10n;
    final IenSignReady? signing = state.signing;
    if (state.phase == IenSignPhase.signing && signing != null) {
      // The QSIGN page owns the whole screen, as the video room's sheet does. Its own
      // close button is the way out, and either ending reconciles with the server rather
      // than assuming an answer.
      return Scaffold(
        body: SessionSigningSheet(
          key: const Key('ien-sign-provider'),
          page: signing.page,
          refusal: null,
          onClose: onSigningClosed,
          onFinished: onSigningFinished,
        ),
      );
    }
    final EnbSigningStatus? enb = state.enb;
    if (state.bookStep == IenBookStep.sign &&
        state.bookSheetOpen &&
        enb != null) {
      // The book entry owns the whole screen, as the video room's sheet does.
      final Object? failure = state.bookFailure;
      return Scaffold(
        body: EnbBookSigningSheet(
          key: const Key('ien-book-sheet'),
          status: enb,
          isBusy: state.bookBusy,
          failure: failure == null
              ? null
              : failure is IenBookSignatureLost
              ? l10n.enbSignatureLost
              : FailureCopy.of(l10n, FailureMapper.map(failure)).body,
          onSign: onBookSign,
          onClose: onBookSheetClose,
        ),
      );
    }
    return Scaffold(
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Align(
              alignment: Alignment.centerLeft,
              child: Padding(
                // The page gutter, where every other Back starts (MQA-13).
                padding: const EdgeInsetsDirectional.only(
                  start: AppLayout.pageGutter,
                ),
                child: QBackControl(label: l10n.commonBack, onPressed: onBack),
              ),
            ),
            Expanded(child: _body(context, l10n)),
          ],
        ),
      ),
      bottomNavigationBar: _hasChecks ? _footer(l10n) : null,
    );
  }

  /// The check-in page (statement, liveness, location, presence) keeps its one action in a
  /// sticky footer (ENP spec §4.17 screen 6), white with a hairline on top.
  bool get _hasChecks =>
      state.phase == IenSignPhase.checking || state.phase == IenSignPhase.ready;

  Widget _footer(AppL10n l10n) {
    final bool ready = state.phase == IenSignPhase.ready;
    final bool preSigned = state.preSigned;
    return QStickyFooter(
      children: <Widget>[
        QButton.primary(
          key: const Key('ien-sign-continue'),
          label: preSigned ? l10n.ienSignDone : l10n.ienSignContinue,
          onPressed: ready ? onContinue : null,
          disabledReason: ready ? null : l10n.ienSignContinueDisabled,
          isLoading: state.handingOff,
          loadingLabel: l10n.ienSignOpening,
          analyticsAction: 'ien_sign_continue',
        ),
      ],
    );
  }

  Widget _body(BuildContext context, AppL10n l10n) {
    switch (state.phase) {
      case IenSignPhase.loading:
        return Center(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              CircularProgressIndicator(semanticsLabel: l10n.ienSignLoading),
              const SizedBox(height: AppSpacing.md),
              Text(l10n.ienSignLoading),
            ],
          ),
        );
      case IenSignPhase.loadFailed:
        return _Notice(
          key: const Key('ien-sign-load-failed'),
          title: l10n.ienSignTitle,
          body: l10n.ienSignLoadFailed,
          action: QButton.primary(
            label: l10n.shellRetryAction,
            onPressed: onReload,
          ),
        );
      case IenSignPhase.noDocument:
        return _Notice(
          key: const Key('ien-sign-no-document'),
          title: l10n.ienSignTitle,
          body: l10n.ienSignNoDocument,
        );
      case IenSignPhase.locked:
        final DateTime? opens = state.opensAt;
        return _Notice(
          key: const Key('ien-sign-locked'),
          title: l10n.ienSignLockedTitle,
          body: l10n.ienSignLockedBody(
            opens == null ? '' : context.formatDateTime(opens),
          ),
        );
      case IenSignPhase.witnessWaiting:
        return _Notice(
          key: const Key('ien-sign-witness-waiting'),
          title: l10n.ienSignWitnessTitle,
          body: l10n.ienSignWitnessBody,
          busy: true,
        );
      case IenSignPhase.checking:
      case IenSignPhase.ready:
      case IenSignPhase.signing:
        return _checks(context, l10n);
      case IenSignPhase.confirming:
        return _confirming(context, l10n);
      case IenSignPhase.signed:
        return _signed(context, l10n);
      case IenSignPhase.attested:
        return _attested(context, l10n);
      case IenSignPhase.book:
        return _bookOnly(context, l10n);
    }
  }

  IenBookSection _bookSection() => IenBookSection(
    state: state,
    gateSteps: <Widget>[
      Builder(builder: (BuildContext c) => _liveness(c, c.l10n)),
      Builder(builder: (BuildContext c) => _location(c, c.l10n)),
      if (state.location == IenLocationStatus.verified ||
          state.presence != null ||
          state.presenceError != null)
        Builder(builder: (BuildContext c) => _presence(c, c.l10n)),
    ],
    onRetry: onBookRetry,
    onOpenSheet: onBookSheetOpen,
    onOpenSealed: onOpenSealed,
  );

  /// Pre-signed: the statement is recorded, then the book follows (IEN-4).
  Widget _attested(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          key: const Key('ien-sign-attested'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                l10n.ienSignAttestedTitle,
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(l10n.ienSignAttestedBody, style: theme.textTheme.bodyLarge),
            const SizedBox(height: AppSpacing.md),
            _bookSection(),
            const SizedBox(height: AppSpacing.lg),
            QButton.primary(
              key: const Key('ien-sign-attested-done'),
              label: l10n.ienSignDone,
              onPressed: onBack,
              analyticsAction: 'ien_sign_attested_done',
            ),
          ],
        ),
      ),
    );
  }

  /// Opened at the notarial book link: only the book (IEN-4).
  Widget _bookOnly(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          key: const Key('ien-book-page'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                l10n.ienBookPageTitle,
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            _bookSection(),
            const SizedBox(height: AppSpacing.lg),
            QButton.primary(
              key: const Key('ien-book-done'),
              label: l10n.ienSignDone,
              onPressed: onBack,
              analyticsAction: 'ien_book_done',
            ),
          ],
        ),
      ),
    );
  }

  /// Why the signer is back at the gate, or waiting on the server (IEN-3).
  String? _noticeText(AppL10n l10n) => switch (state.notice) {
    IenSignNotice.notRecorded => l10n.vidSignNotRecorded,
    IenSignNotice.declined => l10n.vidSignDeclinedByParty,
    null => null,
  };

  Widget _confirming(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final String? notice = _noticeText(l10n);
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          key: const Key('ien-sign-confirming'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            // **Says what is known** (MQA-13 O). Once the roster has no signature and the
            // signer is asked whether they finished, "Confirming your signature" claimed
            // one that may not exist; this state says it is not showing instead.
            Semantics(
              header: true,
              child: Text(
                state.askSigned
                    ? l10n.ienSignNotShowingTitle
                    : l10n.ienSignConfirmingTitle,
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              state.askSigned
                  ? l10n.ienSignNotShowingBody
                  : l10n.ienSignConfirmingBody,
              style: theme.textTheme.bodyLarge,
            ),
            if (notice != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              QStatusBadge(
                key: const Key('ien-sign-notice'),
                label: notice,
                tone: QStatusTone.error,
                wordSafe: true,
              ),
            ],
            if (state.rosterPolling) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              CircularProgressIndicator(
                semanticsLabel: l10n.ienSignConfirmingTitle,
              ),
            ],
            if (state.roster != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              _Roster(roster: state.roster!),
            ],
            if (state.askSigned) ...<Widget>[
              const SizedBox(height: AppSpacing.lg),
              Semantics(
                liveRegion: true,
                child: Text(
                  l10n.ienSignAskSigned,
                  key: const Key('ien-sign-ask-signed'),
                  style: theme.textTheme.titleMedium,
                ),
              ),
              const SizedBox(height: AppSpacing.md),
              QButton.primary(
                key: const Key('ien-sign-confirm-signed'),
                label: l10n.ienSignConfirmSigned,
                onPressed: onConfirmSigned,
                analyticsAction: 'ien_sign_confirm_signed',
              ),
              const SizedBox(height: AppSpacing.sm),
              QButton.secondary(
                key: const Key('ien-sign-not-signed'),
                label: l10n.ienSignNotSigned,
                onPressed: onNotSigned,
                analyticsAction: 'ien_sign_not_signed',
              ),
            ] else if (!state.rosterPolling) ...<Widget>[
              const SizedBox(height: AppSpacing.lg),
              QButton.primary(
                key: const Key('ien-sign-check-signed'),
                label: l10n.ienSignCheckAgain,
                onPressed: onCheckSigned,
                analyticsAction: 'ien_sign_check_signed',
              ),
            ],
          ],
        ),
      ),
    );
  }

  /// The end of the document step: this signer's row reads signed. The notarial book and
  /// the sealed PDF follow below it (IEN-4).
  Widget _signed(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          key: const Key('ien-sign-signed'),
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                l10n.ienSignSignedTitle,
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(
              state.role == 'enp'
                  ? l10n.ienSignSealedBody
                  : l10n.ienSignSignedBody,
              style: theme.textTheme.bodyLarge,
            ),
            if (state.roster != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              _Roster(roster: state.roster!),
            ],
            const SizedBox(height: AppSpacing.md),
            if (state.role != 'enp') _bookSection(),
            const SizedBox(height: AppSpacing.lg),
            QButton.primary(
              key: const Key('ien-sign-signed-done'),
              label: l10n.ienSignDone,
              onPressed: onBack,
              analyticsAction: 'ien_sign_signed_done',
            ),
          ],
        ),
      ),
    );
  }

  Widget _checks(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final bool ready = state.phase == IenSignPhase.ready;
    final bool preSigned = state.preSigned;
    final String? notice = _noticeText(l10n);
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(
                l10n.ienSignTitle,
                style: theme.textTheme.headlineMedium,
              ),
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(l10n.ienSignIntro, style: theme.textTheme.bodyLarge),
            const SizedBox(height: AppSpacing.md),
            _statement(context, l10n),
            const SizedBox(height: AppSpacing.md),
            _liveness(context, l10n),
            const SizedBox(height: AppSpacing.md),
            _location(context, l10n),
            if (state.location == IenLocationStatus.verified ||
                state.presence != null ||
                state.presenceError != null) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              _presence(context, l10n),
            ],
            const SizedBox(height: AppSpacing.lg),
            if (ready) ...<Widget>[
              QSoftCard(
                key: const Key('ien-sign-ready'),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: <Widget>[
                    Semantics(
                      header: true,
                      child: Text(
                        l10n.ienSignReadyTitle,
                        style: theme.textTheme.titleMedium,
                      ),
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      preSigned
                          ? l10n.ienSignPreSignedReadyBody
                          : state.role == 'enp'
                          ? l10n.ienSignReadyBodyNotary
                          : l10n.ienSignReadyBody,
                      style: theme.textTheme.bodyMedium,
                    ),
                  ],
                ),
              ),
              const SizedBox(height: AppSpacing.md),
            ],
            if (notice != null) ...<Widget>[
              QStatusBadge(
                key: const Key('ien-sign-notice'),
                label: notice,
                tone: QStatusTone.error,
                wordSafe: true,
              ),
              const SizedBox(height: AppSpacing.md),
            ],
            if (state.handOffFailed) ...<Widget>[
              QStatusBadge(
                key: const Key('ien-sign-handoff-failed'),
                label: state.handOffError == null
                    ? l10n.apptEntryCouldNotOpen
                    : FailureCopy.of(
                        l10n,
                        FailureMapper.map(state.handOffError!),
                      ).body,
                tone: QStatusTone.error,
                wordSafe: true,
              ),
              const SizedBox(height: AppSpacing.md),
            ],
          ],
        ),
      ),
    );
  }

  Widget _statement(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final SignerAttestation? a = state.attestation;
    final bool owed = a != null && a.isOutstanding;
    final bool missingText = state.statementMissingText;
    final String? roleLabel = switch (a?.role) {
      'principal' => l10n.enbRolePrincipal,
      'witness' => l10n.enbRoleWitness,
      _ => null,
    };
    return _Step(
      key: const Key('ien-sign-statement'),
      title: l10n.ienSignStatementTitle,
      children: <Widget>[
        if (!owed)
          Text(
            (a?.acknowledged ?? false)
                ? l10n.ienSignStatementRecorded
                : l10n.ienSignStatementNotNeeded,
            style: theme.textTheme.bodyMedium,
          )
        else if (missingText)
          Text(
            l10n.vidSignAcknowledgeMissing,
            style: theme.textTheme.bodyMedium?.copyWith(
              color: theme.colorScheme.error,
            ),
          )
        else ...<Widget>[
          if (roleLabel != null)
            Padding(
              padding: const EdgeInsets.only(bottom: AppSpacing.xs),
              child: Text(roleLabel, style: theme.textTheme.labelLarge),
            ),
          // The server's words, verbatim and in full: this is what the signer confirms.
          Text(
            a.text ?? '',
            key: const Key('ien-sign-statement-text'),
            style: theme.textTheme.bodyMedium,
          ),
          const SizedBox(height: AppSpacing.xs),
          _TickControl(
            value: state.statementTicked,
            label: l10n.enbAcknowledge,
            onChanged: onTickStatement,
          ),
        ],
      ],
    );
  }

  Widget _liveness(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final bool enabled = state.stepsEnabled;
    final IenLivenessStatus status = state.liveness;
    final String message = switch (status) {
      IenLivenessStatus.checking => l10n.ienSignLivenessChecking,
      IenLivenessStatus.done => l10n.ienSignLivenessDone,
      IenLivenessStatus.missing => l10n.ienSignLivenessMissing,
      IenLivenessStatus.refused => l10n.ienSignLivenessRefused,
    };
    return _Step(
      key: const Key('ien-sign-liveness'),
      title: l10n.ienSignLivenessTitle,
      badge: status == IenLivenessStatus.done
          ? QStatusBadge(
              label: l10n.ienSignLivenessDone,
              tone: QStatusTone.success,
            )
          : null,
      children: <Widget>[
        if (status != IenLivenessStatus.done)
          Text(message, style: theme.textTheme.bodyMedium),
        if (state.livenessError != null)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xs),
            child: Text(
              FailureCopy.of(
                l10n,
                FailureMapper.map(state.livenessError!),
              ).body,
              key: const Key('ien-sign-liveness-error'),
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        if (state.livenessCouldNotOpen)
          Padding(
            padding: const EdgeInsets.only(top: AppSpacing.xs),
            child: Text(
              l10n.ienSignLivenessCouldNotOpen,
              style: theme.textTheme.bodyMedium?.copyWith(
                color: theme.colorScheme.error,
              ),
            ),
          ),
        if (status == IenLivenessStatus.missing ||
            status == IenLivenessStatus.refused) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QButton.secondary(
            key: const Key('ien-sign-liveness-start'),
            label: l10n.ienSignLivenessStart,
            onPressed: enabled ? onStartLiveness : null,
            disabledReason: enabled ? null : _whyDisabled(l10n),
            analyticsAction: 'ien_sign_liveness_start',
          ),
        ],
      ],
    );
  }

  String _whyDisabled(AppL10n l10n) => state.statementMissingText
      ? l10n.vidSignAcknowledgeMissing
      : l10n.ienSignStatementFirst;

  Widget _location(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final IenLocationStatus status = state.location;
    final bool livenessDone = state.liveness == IenLivenessStatus.done;
    final bool canRun = state.stepsEnabled && livenessDone;
    final String message = switch (status) {
      IenLocationStatus.idle => l10n.ienSignLocationIdle,
      IenLocationStatus.checking => l10n.ienSignLocationChecking,
      IenLocationStatus.verified => l10n.ienSignLocationVerified,
      IenLocationStatus.unknown => l10n.ienSignLocationUnknown,
      IenLocationStatus.failed => switch (state.locationFailure) {
        CheckFailure.permissionDenied => l10n.ienSignLocationDenied,
        CheckFailure.locationOff => l10n.vidFixLocationOff,
        CheckFailure.locationUnavailable => l10n.vidFixLocationUnavailable,
        CheckFailure.outsideJurisdiction => l10n.vidFixOutsideJurisdiction,
        CheckFailure.behindVpn => l10n.vidFixBehindVpn,
        _ => l10n.ienSignLocationUnknown,
      },
    };
    final bool retry =
        status == IenLocationStatus.failed ||
        status == IenLocationStatus.unknown;
    return _Step(
      key: const Key('ien-sign-location'),
      title: l10n.ienSignLocationTitle,
      badge: status == IenLocationStatus.verified
          ? QStatusBadge(
              label: l10n.ienSignLocationVerified,
              tone: QStatusTone.success,
            )
          : null,
      children: <Widget>[
        if (status != IenLocationStatus.verified)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              if (status == IenLocationStatus.checking)
                Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.sm),
                  child: SizedBox(
                    width: AppSizing.iconSm,
                    height: AppSizing.iconSm,
                    child: CircularProgressIndicator(
                      semanticsLabel: l10n.ienSignLocationChecking,
                    ),
                  ),
                ),
              Expanded(
                child: Text(
                  message,
                  key: const Key('ien-sign-location-message'),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: retry ? theme.colorScheme.error : null,
                  ),
                ),
              ),
            ],
          ),
        if (status == IenLocationStatus.idle || retry) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QButton.secondary(
            key: const Key('ien-sign-location-start'),
            label: retry ? l10n.ienSignCheckAgain : l10n.ienSignLocationStart,
            onPressed: canRun ? onCheckLocation : null,
            disabledReason: canRun
                ? null
                : (state.stepsEnabled
                      ? l10n.ienSignContinueDisabled
                      : _whyDisabled(l10n)),
            analyticsAction: 'ien_sign_location_check',
          ),
        ],
      ],
    );
  }

  Widget _presence(BuildContext context, AppL10n l10n) {
    final ThemeData theme = Theme.of(context);
    final PresenceStatus? presence = state.presence;
    final bool open = presence?.gateOpen ?? false;
    final PresenceBlockedReason? reason = presence?.blockedReason;
    final bool waitingOnNotary =
        reason == PresenceBlockedReason.counterpartAbsent ||
        reason == PresenceBlockedReason.counterpartStale;

    String? message;
    if (state.capturing) {
      message = l10n.ienSignPresenceRecording;
    } else if (state.presenceError != null) {
      message = FailureCopy.of(
        l10n,
        FailureMapper.map(state.presenceError!),
      ).body;
    } else if (presence != null && !open) {
      message = _blockedCopy(l10n, presence);
    }

    final bool canRetry =
        !state.capturing &&
        !open &&
        !waitingOnNotary &&
        (state.presenceError != null || presence != null);

    return _Step(
      key: const Key('ien-sign-presence'),
      title: state.role == 'enp'
          ? l10n.ienSignPresenceTitleNotary
          : l10n.ienSignPresenceTitle,
      badge: open
          ? QStatusBadge(
              label: l10n.ienSignReadyTitle,
              tone: QStatusTone.success,
            )
          : null,
      children: <Widget>[
        if (message != null)
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: <Widget>[
              if (state.capturing)
                Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.sm),
                  child: SizedBox(
                    width: AppSizing.iconSm,
                    height: AppSizing.iconSm,
                    child: CircularProgressIndicator(
                      semanticsLabel: l10n.ienSignPresenceRecording,
                    ),
                  ),
                ),
              Expanded(
                child: Text(
                  message,
                  key: const Key('ien-sign-presence-message'),
                  style: theme.textTheme.bodyMedium,
                ),
              ),
            ],
          ),
        if (canRetry) ...<Widget>[
          const SizedBox(height: AppSpacing.sm),
          QButton.secondary(
            key: const Key('ien-sign-presence-retry'),
            label: l10n.ienSignCheckAgain,
            onPressed: onCheckLocation,
            analyticsAction: 'ien_sign_presence_retry',
          ),
        ],
      ],
    );
  }

  /// The words for a closed gate, from the server's `blockedReason` and distance.
  static String _blockedCopy(AppL10n l10n, PresenceStatus presence) {
    final int radius = presence.radiusMeters ?? 50;
    return switch (presence.blockedReason) {
      PresenceBlockedReason.tooFar =>
        presence.distanceMeters == null
            ? l10n.ienSignBlockedTooFarNoDistance(radius)
            : l10n.ienSignBlockedTooFar(presence.distanceMeters!, radius),
      PresenceBlockedReason.counterpartAbsent =>
        l10n.ienSignBlockedNotaryAbsent,
      PresenceBlockedReason.counterpartStale => l10n.ienSignBlockedNotaryStale,
      PresenceBlockedReason.selfStale => l10n.ienSignBlockedSelfStale,
      PresenceBlockedReason.livenessMissing => l10n.ienSignBlockedLiveness,
      PresenceBlockedReason.locationMissing ||
      PresenceBlockedReason.selfNotCaptured => l10n.ienSignBlockedLocation,
      PresenceBlockedReason.gpsAccuracyLow => l10n.ienSignBlockedAccuracy,
      PresenceBlockedReason.other || null => l10n.ienSignBlockedOther,
    };
  }
}

/// A centred message with nothing to do (locked, witness wait, no document).
class _Notice extends StatelessWidget {
  const _Notice({
    super.key,
    required this.title,
    required this.body,
    this.action,
    this.busy = false,
  });

  final String title;
  final String body;
  final Widget? action;
  final bool busy;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return SingleChildScrollView(
      padding: AppLayout.pagePadding,
      child: QReadableWidth(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: <Widget>[
            Semantics(
              header: true,
              child: Text(title, style: theme.textTheme.headlineMedium),
            ),
            const SizedBox(height: AppSpacing.sm),
            Text(body, style: theme.textTheme.bodyLarge),
            if (busy) ...<Widget>[
              const SizedBox(height: AppSpacing.md),
              CircularProgressIndicator(semanticsLabel: body),
            ],
            if (action != null) ...<Widget>[
              const SizedBox(height: AppSpacing.lg),
              action!,
            ],
          ],
        ),
      ),
    );
  }
}

/// One check of the check-in card: a white tile with its state mark, a heading, an
/// optional status badge, and its content, on the grey summary surface (ENP spec §1.1).
class _Step extends StatelessWidget {
  const _Step({
    super.key,
    required this.title,
    required this.children,
    this.badge,
  });

  final String title;
  final Widget? badge;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final bool done = badge != null;
    return QSoftCard(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Container(
            width: 40,
            height: 40,
            decoration: BoxDecoration(
              color: theme.colorScheme.surfaceContainerLowest,
              borderRadius: BorderRadius.circular(AppRadius.field),
            ),
            alignment: Alignment.center,
            child: ExcludeSemantics(
              child: Icon(
                done
                    ? Icons.check_circle_outline
                    : Icons.radio_button_unchecked,
                size: 22,
                color: done
                    ? AppSemanticColors.success
                    : AppSemanticColors.textSecondary,
              ),
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                // Stacked, not side by side: at 200% text a title and a badge in one row
                // leave neither enough width to keep its words whole.
                Semantics(
                  header: true,
                  child: Text(title, style: theme.textTheme.titleMedium),
                ),
                if (badge != null) ...<Widget>[
                  const SizedBox(height: AppSpacing.xs),
                  Align(alignment: Alignment.centerLeft, child: badge),
                ],
                const SizedBox(height: AppSpacing.xs),
                ...children,
              ],
            ),
          ),
        ],
      ),
    );
  }
}

/// The statement's confirmation box, as a single labelled, checkable control.
class _TickControl extends StatelessWidget {
  const _TickControl({
    required this.value,
    required this.label,
    required this.onChanged,
  });

  final bool value;
  final String label;
  final ValueChanged<bool> onChanged;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    return Semantics(
      checked: value,
      label: label,
      excludeSemantics: true,
      child: QTapTarget(
        child: InkWell(
          key: const Key('ien-sign-statement-tick'),
          onTap: () => onChanged(!value),
          borderRadius: AppRadius.mdAll,
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.sm),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Checkbox(
                  value: value,
                  onChanged: (bool? next) => onChanged(next ?? false),
                ),
                const SizedBox(width: AppSpacing.sm),
                Expanded(child: Text(label, style: theme.textTheme.bodyMedium)),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

/// The signer list for the document: who is on it and who has signed (IEN-3).
///
/// Read from `GET …/signers`, never worked out here. Each row is one control to a screen
/// reader, naming the person, their capacity and where they stand.
class _Roster extends StatelessWidget {
  const _Roster({required this.roster});

  final MeetingDocumentSigners roster;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return QSoftCard(
      key: const Key('ien-sign-roster'),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Semantics(
            header: true,
            child: Text(
              l10n.ienSignRosterTitle,
              style: theme.textTheme.titleMedium,
            ),
          ),
          if (roster.totalCount > 0) ...<Widget>[
            const SizedBox(height: AppSpacing.xs),
            Text(
              l10n.vidSignProgress(roster.signedCount, roster.totalCount),
              style: theme.textTheme.bodyMedium,
            ),
          ],
          for (final DocumentSigner row in roster.signers) ...<Widget>[
            const SizedBox(height: AppSpacing.sm),
            _RosterRow(row: row),
          ],
        ],
      ),
    );
  }
}

class _RosterRow extends StatelessWidget {
  const _RosterRow({required this.row});

  final DocumentSigner row;

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    final String role = switch (row.role) {
      'notary' => l10n.ienSignRoleNotary,
      'principal' => l10n.enbRolePrincipal,
      'witness' => l10n.enbRoleWitness,
      _ => '',
    };
    final bool signed = row.turn == SignerTurn.signed;
    final String status = signed
        ? l10n.ienSignRosterSigned
        : l10n.ienSignRosterWaiting;
    final String name = row.displayName.isEmpty ? row.email : row.displayName;
    return Semantics(
      container: true,
      label: '$name, $role, $status',
      excludeSemantics: true,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: <Widget>[
                Text(name, style: theme.textTheme.bodyLarge),
                if (role.isNotEmpty)
                  Text(role, style: theme.textTheme.bodySmall),
              ],
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          QStatusBadge(
            label: status,
            tone: signed ? QStatusTone.success : QStatusTone.inProgress,
          ),
        ],
      ),
    );
  }
}
