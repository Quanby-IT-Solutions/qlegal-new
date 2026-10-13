import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/location_pipeline.dart';
import 'package:mobile/features/session/data/presence_client.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
import 'package:mobile/features/settings/data/profile_client.dart';
import 'package:mobile/features/settings/presentation/screens/settings_route.dart';
import 'package:mobile/services/api/api_client.dart';

/// The in-person presence gate's transport.
final Provider<PresenceClient> presenceClientProvider =
    Provider<PresenceClient>(
      (Ref ref) => HttpPresenceClient(ref.watch(dioProvider)),
    );

/// The current time. A provider so a test can stand on either side of the 15-minute lock.
final Provider<DateTime Function()> ienSignClockProvider =
    Provider<DateTime Function()>((Ref ref) => DateTime.now);

/// How often the page re-reads the gate (and, for a witness, the principal's progress).
final Provider<Duration> ienSignPollIntervalProvider = Provider<Duration>(
  (Ref ref) => const Duration(seconds: 5),
);

/// Everything the page needs once the gate is open and the signer taps Continue.
@immutable
class IenSignReady {
  const IenSignReady({
    required this.appointmentId,
    required this.documentFileId,
    required this.role,
    required this.signUrl,
  });

  final String appointmentId;
  final String documentFileId;
  final String role;

  /// The server's signing link, released only after the statement and the presence gate.
  final String signUrl;
}

/// How many times the page re-reads the roster after a signature, before it stops and
/// offers a button instead. With the 5 s poll that is a minute.
const int ienSignRosterPollLimit = 12;

/// Which page: the appointment, the document and the signer's capacity.
@immutable
class IenSignArgs {
  const IenSignArgs({
    required this.appointmentId,
    this.documentFileId = '',
    this.role = 'principal',
  });

  final String appointmentId;

  /// Empty means "the appointment's first booked document".
  final String documentFileId;

  /// `principal`, `witness` or `enp`, as the link names it.
  final String role;

  /// Reads `role` from a link. Anything unknown is the principal, which is web's default.
  static String roleFrom(String? raw) => switch (raw?.trim().toLowerCase()) {
    'witness' => 'witness',
    'enp' => 'enp',
    _ => 'principal',
  };

  @override
  bool operator ==(Object other) =>
      other is IenSignArgs &&
      other.appointmentId == appointmentId &&
      other.documentFileId == documentFileId &&
      other.role == role;

  @override
  int get hashCode => Object.hash(appointmentId, documentFileId, role);
}

enum IenSignPhase {
  /// Reading the appointment and the statement.
  loading,

  /// The reads failed.
  loadFailed,

  /// The appointment carries no document for this signer.
  noDocument,

  /// Before slot minus 15 minutes. Nothing can be done yet.
  locked,

  /// A witness, while the principal has not signed.
  witnessWaiting,

  /// The statement, liveness, location and presence steps.
  checking,

  /// The gate is open.
  ready,

  /// The provider's signing page is open inside the app (IEN-3).
  signing,

  /// The signing page has closed and the page is asking the server whether this signer's
  /// row reads signed. Shows the roster as it comes.
  confirming,

  /// This signer's row reads signed. **The seam for the notarial book (PAL-136) is here.**
  signed,

  /// Pre-signed mode: the statement is recorded and there is nothing to sign on this
  /// page (IEN-3).
  attested,
}

/// Why a signer is back at the open gate, or stuck confirming, after the signing page.
enum IenSignNotice {
  /// The page closed with no signature (cancelled, expired, or the page failed).
  notRecorded,

  /// A party declined the document.
  declined,

  /// The provider reported a signature but the server could not be told. **The signature
  /// exists**, so this never says "failed to sign".
  recordFailed,
}

enum IenLivenessStatus { checking, done, missing, refused }

enum IenLocationStatus { idle, checking, verified, failed, unknown }

const Object _unset = Object();

@immutable
class IenSignState {
  const IenSignState({
    this.phase = IenSignPhase.loading,
    this.role = 'principal',
    this.opensAt,
    this.documentFileId = '',
    this.attestation,
    this.statementTicked = false,
    this.liveness = IenLivenessStatus.checking,
    this.livenessError,
    this.livenessCouldNotOpen = false,
    this.location = IenLocationStatus.idle,
    this.locationFailure,
    this.capturing = false,
    this.presence,
    this.presenceError,
    this.handingOff = false,
    this.handOffFailed = false,
    this.handOffError,
    this.signing,
    this.notice,
    this.roster,
    this.rosterPolling = false,
  });

  final IenSignPhase phase;

  /// The capacity this page is open in: `principal`, `witness` or `enp`.
  final String role;

  /// When the page unlocks. Set while [phase] is locked.
  final DateTime? opensAt;

  /// The document being signed, resolved from the link or from the appointment.
  final String documentFileId;

  /// What the server says this signer owes, with its own wording.
  final SignerAttestation? attestation;
  final bool statementTicked;

  final IenLivenessStatus liveness;
  final Object? livenessError;
  final bool livenessCouldNotOpen;

  final IenLocationStatus location;
  final CheckFailure? locationFailure;

  final bool capturing;

  /// The gate as the server last reported it.
  final PresenceStatus? presence;
  final Object? presenceError;

  final bool handingOff;
  final bool handOffFailed;
  final Object? handOffError;

  /// The link the in-app signing page is showing. Set while [phase] is signing.
  final IenSignReady? signing;

  /// What the last trip to the signing page left behind. Cleared when it is tried again.
  final IenSignNotice? notice;

  /// The signer list as the server last reported it.
  final MeetingDocumentSigners? roster;

  /// The page is still re-reading the roster by itself.
  final bool rosterPolling;

  /// The statement owes nothing, or has been ticked.
  bool get statementOk {
    final SignerAttestation? a = attestation;
    if (a == null) return false;
    return !a.isOutstanding || statementTicked;
  }

  /// The statement is owed but the notary configured no words for it.
  bool get statementMissingText => attestation?.isBlockedByMissingText ?? false;

  /// The other steps are enabled.
  bool get stepsEnabled => statementOk && !statementMissingText;

  bool get gateOpen => presence?.gateOpen ?? false;

  /// Pre-signed mode for a principal or a witness: they attest and tap Done; the notary
  /// signs. Web's `isPreSignedParty`.
  bool get preSigned => role != 'enp' && (attestation?.isPreSigned ?? false);

  IenSignState copyWith({
    IenSignPhase? phase,
    Object? opensAt = _unset,
    String? documentFileId,
    SignerAttestation? attestation,
    bool? statementTicked,
    IenLivenessStatus? liveness,
    Object? livenessError = _unset,
    bool? livenessCouldNotOpen,
    IenLocationStatus? location,
    Object? locationFailure = _unset,
    bool? capturing,
    Object? presence = _unset,
    Object? presenceError = _unset,
    bool? handingOff,
    bool? handOffFailed,
    Object? handOffError = _unset,
    Object? signing = _unset,
    Object? notice = _unset,
    MeetingDocumentSigners? roster,
    bool? rosterPolling,
  }) => IenSignState(
    phase: phase ?? this.phase,
    role: role,
    opensAt: identical(opensAt, _unset) ? this.opensAt : opensAt as DateTime?,
    documentFileId: documentFileId ?? this.documentFileId,
    attestation: attestation ?? this.attestation,
    statementTicked: statementTicked ?? this.statementTicked,
    liveness: liveness ?? this.liveness,
    livenessError: identical(livenessError, _unset)
        ? this.livenessError
        : livenessError,
    livenessCouldNotOpen: livenessCouldNotOpen ?? this.livenessCouldNotOpen,
    location: location ?? this.location,
    locationFailure: identical(locationFailure, _unset)
        ? this.locationFailure
        : locationFailure as CheckFailure?,
    capturing: capturing ?? this.capturing,
    presence: identical(presence, _unset)
        ? this.presence
        : presence as PresenceStatus?,
    presenceError: identical(presenceError, _unset)
        ? this.presenceError
        : presenceError,
    handingOff: handingOff ?? this.handingOff,
    handOffFailed: handOffFailed ?? this.handOffFailed,
    handOffError: identical(handOffError, _unset)
        ? this.handOffError
        : handOffError,
    signing: identical(signing, _unset)
        ? this.signing
        : signing as IenSignReady?,
    notice: identical(notice, _unset) ? this.notice : notice as IenSignNotice?,
    roster: roster ?? this.roster,
    rosterPolling: rosterPolling ?? this.rosterPolling,
  );
}

final ienSignControllerProvider = NotifierProvider.autoDispose
    .family<IenSignController, IenSignState, IenSignArgs>(
      IenSignController.new,
    );

/// Runs the in-person sign page (IEN-2).
///
/// **The order is the web's** (`ien-sign-route-entry.tsx`, `ien-presence-gate.tsx`): the
/// schedule lock, the witness wait, then the statement, today's liveness and the location
/// together, then the capture, then the status poll until the server says `gateOpen`. The
/// server decides every step; this class only sequences them and never treats a failed
/// read as a pass.
class IenSignController extends Notifier<IenSignState> {
  IenSignController(this.args);

  final IenSignArgs args;

  bool _alive = true;
  Timer? _unlockTimer;
  Timer? _poll;
  PresenceClient get _presence => ref.read(presenceClientProvider);

  @override
  IenSignState build() {
    ref.onDispose(() {
      _alive = false;
      _unlockTimer?.cancel();
      _poll?.cancel();
      _rosterPoll?.cancel();
    });
    ref.listen<AsyncValue<DailyLiveness>>(dailyLivenessControllerProvider, (
      AsyncValue<DailyLiveness>? _,
      AsyncValue<DailyLiveness> next,
    ) {
      _onLiveness(next);
    });
    Future<void>.microtask(_load);
    return IenSignState(
      role: args.role,
      liveness: _livenessFrom(ref.read(dailyLivenessControllerProvider)),
    );
  }

  static IenLivenessStatus _livenessFrom(AsyncValue<DailyLiveness> value) {
    final DailyLiveness? live = value.value;
    if (live == null) return IenLivenessStatus.checking;
    if (!live.isOutstanding) return IenLivenessStatus.done;
    return live.wasRefused
        ? IenLivenessStatus.refused
        : IenLivenessStatus.missing;
  }

  void _onLiveness(AsyncValue<DailyLiveness> next) {
    if (!_alive) return;
    final IenLivenessStatus status = _livenessFrom(next);
    state = state.copyWith(liveness: status, livenessCouldNotOpen: false);
    _advance();
  }

  Future<void> _load() async {
    try {
      final SessionAppointment appointment = await ref
          .read(sessionJoinClientProvider)
          .sessionAppointment(args.appointmentId);
      String documentFileId = args.documentFileId;
      if (documentFileId.isEmpty) {
        final AppointmentSigning signing = await ref
            .read(ienSigningReaderProvider)
            .read(args.appointmentId);
        documentFileId = signing.documentFileId ?? '';
      }
      if (!_alive) return;
      if (documentFileId.isEmpty) {
        state = state.copyWith(phase: IenSignPhase.noDocument);
        return;
      }
      final SignerAttestation attestation = await ref
          .read(ienAttestationClientProvider)
          .read(
            appointmentId: args.appointmentId,
            documentFileId: documentFileId,
          );
      if (!_alive) return;
      state = state.copyWith(
        documentFileId: documentFileId,
        attestation: attestation,
        opensAt: appointment.signingOpensAt(args.role),
      );
      await _afterLoad();
    } on Object {
      if (_alive) state = state.copyWith(phase: IenSignPhase.loadFailed);
    }
  }

  /// Re-reads everything after a failed load.
  void reload() {
    state = IenSignState(role: args.role);
    _onLiveness(ref.read(dailyLivenessControllerProvider));
    unawaited(_load());
  }

  /// Lock first, then the witness wait, then the checks.
  Future<void> _afterLoad() async {
    final DateTime now = ref.read(ienSignClockProvider)();
    final DateTime? opens = state.opensAt;
    if (opens != null && now.isBefore(opens)) {
      state = state.copyWith(phase: IenSignPhase.locked);
      _unlockTimer?.cancel();
      _unlockTimer = Timer(opens.difference(now), () {
        if (_alive) unawaited(_afterLoad());
      });
      return;
    }
    if (args.role == 'witness' && !await _principalsSigned()) {
      if (!_alive) return;
      state = state.copyWith(phase: IenSignPhase.witnessWaiting);
      _startPoll();
      return;
    }
    if (!_alive) return;
    _poll?.cancel();
    state = state.copyWith(phase: IenSignPhase.checking);
    _advance();
  }

  /// Every principal on the document has signed. A roster that cannot be read does not
  /// hold the witness back, as on web: the server refuses an out-of-turn link anyway.
  Future<bool> _principalsSigned() async {
    try {
      final MeetingDocumentSigners roster = await ref
          .read(ienSigningClientProvider)
          .signers(
            meetingId: args.appointmentId,
            documentId: state.documentFileId,
          );
      final List<DocumentSigner> principals = roster.signers
          .where((DocumentSigner s) => s.role == 'principal')
          .toList();
      if (principals.isEmpty) return false;
      return principals.every(
        (DocumentSigner s) => s.turn == SignerTurn.signed,
      );
    } on Object {
      return true;
    }
  }

  void _startPoll() {
    _poll?.cancel();
    _poll = Timer.periodic(ref.read(ienSignPollIntervalProvider), (Timer _) {
      unawaited(_tick());
    });
  }

  Future<void> _tick() async {
    if (!_alive) return;
    if (state.phase == IenSignPhase.witnessWaiting) {
      if (await _principalsSigned() && _alive) await _afterLoad();
      return;
    }
    if (state.phase == IenSignPhase.checking && state.presence != null) {
      await _refreshStatus();
    }
  }

  Future<void> _refreshStatus() async {
    try {
      final PresenceStatus status = await _presence.status(args.appointmentId);
      if (!_alive) return;
      _applyPresence(status);
    } on Object {
      // A poll that fails says nothing; the next one asks again.
    }
  }

  void _applyPresence(PresenceStatus status) {
    state = state.copyWith(presence: status, presenceError: null);
    if (status.gateOpen) {
      _poll?.cancel();
      state = state.copyWith(phase: IenSignPhase.ready);
    }
  }

  void tickStatement(bool value) {
    state = state.copyWith(statementTicked: value);
    _advance();
  }

  /// Starts the next step the signer has unlocked and not yet done.
  void _advance() {
    if (!_alive) return;
    final IenSignState s = state;
    if (s.phase != IenSignPhase.checking || !s.stepsEnabled) return;
    if (s.liveness != IenLivenessStatus.done) return;
    if (s.location != IenLocationStatus.idle) return;
    unawaited(checkLocation());
  }

  /// Opens today's liveness flow. The page comes back through the app-resume settle in
  /// `DailyLivenessGate`, which re-reads the status this class listens to.
  Future<void> startLiveness() async {
    state = state.copyWith(livenessError: null, livenessCouldNotOpen: false);
    try {
      final DailyLivenessStartOutcome outcome = await ref
          .read(dailyLivenessControllerProvider.notifier)
          .start();
      if (!_alive) return;
      if (outcome == DailyLivenessStartOutcome.couldNotOpen) {
        state = state.copyWith(livenessCouldNotOpen: true);
      }
    } on Object catch (error) {
      if (_alive) state = state.copyWith(livenessError: error);
    }
  }

  /// Runs the Philippines check, then records presence with the accepted fix.
  ///
  /// Also the retry: it clears the last result first, so a signer who moved closer is
  /// measured again rather than shown the old distance.
  Future<void> checkLocation() async {
    final IenSignState s = state;
    if (!s.stepsEnabled || s.location == IenLocationStatus.checking) return;
    _poll?.cancel();
    state = s.copyWith(
      location: IenLocationStatus.checking,
      locationFailure: null,
      presence: null,
      presenceError: null,
    );
    final LocationPipelineResult result = await LocationPipeline(
      client: ref.read(sessionJoinClientProvider),
      egress: ref.read(publicEgressProbeProvider),
      location: ref.read(deviceLocationProbeProvider),
    ).run(args.appointmentId);
    if (!_alive) return;
    switch (result.status) {
      case LocationPipelineStatus.verified:
        state = state.copyWith(location: IenLocationStatus.verified);
        await _capture(result.fix!);
      case LocationPipelineStatus.failed:
        state = state.copyWith(
          location: IenLocationStatus.failed,
          locationFailure: result.failure,
        );
      case LocationPipelineStatus.unknown:
        state = state.copyWith(location: IenLocationStatus.unknown);
    }
  }

  Future<void> _capture(DeviceFix fix) async {
    state = state.copyWith(capturing: true, presenceError: null);
    try {
      final PresenceStatus status = await _presence.capture(
        appointmentId: args.appointmentId,
        latitude: fix.latitude,
        longitude: fix.longitude,
        accuracyMeters: fix.accuracyMeters,
      );
      if (!_alive) return;
      state = state.copyWith(capturing: false);
      _applyPresence(status);
      if (!status.gateOpen) _startPoll();
    } on Object catch (error) {
      if (!_alive) return;
      state = state.copyWith(capturing: false, presenceError: error);
    }
  }

  /// Records the statement, then either opens the signing page in the app (live) or
  /// finishes (pre-signed).
  Future<void> continueToSigning() async {
    final IenSignState s = state;
    if (s.phase != IenSignPhase.ready || s.handingOff) return;
    state = s.copyWith(
      handingOff: true,
      handOffFailed: false,
      handOffError: null,
      notice: null,
    );
    try {
      final SignerAttestation? attestation = s.attestation;
      if (attestation != null &&
          attestation.isOutstanding &&
          attestation.role != null) {
        await ref
            .read(ienAttestationClientProvider)
            .record(
              appointmentId: args.appointmentId,
              documentFileId: s.documentFileId,
              role: attestation.role!,
            );
      }
      if (s.preSigned) {
        // Nothing is signed on this page: the notary signs once every party has attested.
        if (_alive) {
          state = state.copyWith(
            handingOff: false,
            phase: IenSignPhase.attested,
          );
        }
        return;
      }
      final SigningStep step = await ref
          .read(ienSigningClientProvider)
          .appointmentSignUrl(
            appointmentId: args.appointmentId,
            documentFileId: s.documentFileId,
            role: args.role,
          );
      if (!_alive) return;
      if (!step.canOpen) {
        state = state.copyWith(handingOff: false, handOffFailed: true);
        return;
      }
      state = state.copyWith(
        handingOff: false,
        phase: IenSignPhase.signing,
        signing: IenSignReady(
          appointmentId: args.appointmentId,
          documentFileId: s.documentFileId,
          role: args.role,
          signUrl: step.signUrl!,
        ),
      );
    } on Object catch (error) {
      if (_alive) {
        state = state.copyWith(
          handingOff: false,
          handOffFailed: true,
          handOffError: error,
        );
      }
    }
  }

  // ---- After the signing page (IEN-3) ------------------------------------------------

  Timer? _rosterPoll;
  int _rosterTicks = 0;
  bool _reading = false;

  IenSigningClient get _signing => ref.read(ienSigningClientProvider);

  /// The signing page reached a return address the app can read.
  ///
  /// DocuSign says how it ended in an `event` parameter; only `signing_complete` is a
  /// signature. Anything else that ends the page (DocOnChain's own finish page) carries no
  /// verdict, so the server is asked, exactly as when the signer closes the page.
  void onProviderReturn(String url) {
    final DocusignReturn? ending = DocusignReturn.parse(url);
    if (ending == null) {
      unawaited(signingClosed());
    } else {
      unawaited(signingOutcome(ending.outcome));
    }
  }

  /// The signing page said how it ended.
  Future<void> signingOutcome(SigningOutcome outcome) async {
    if (state.phase != IenSignPhase.signing) return;
    switch (outcome) {
      case SigningOutcome.signed:
        await _recordSignature(providerConfirmed: true);
      case SigningOutcome.declined:
        // A refusal is a decision. mark-signed must not run against it.
        _backToReady(IenSignNotice.declined);
      case SigningOutcome.abandoned:
        _backToReady(IenSignNotice.notRecorded);
    }
  }

  /// The signer closed the page, or it ended with no verdict. Neither answer is assumed:
  /// the server says whether a signature landed.
  Future<void> signingClosed() async {
    if (state.phase != IenSignPhase.signing) return;
    await _reconcile();
  }

  /// The "Check again" action while confirming.
  Future<void> checkSigned() async {
    if (state.phase != IenSignPhase.confirming) return;
    await _reconcile();
  }

  void _backToReady(IenSignNotice notice) {
    _rosterPoll?.cancel();
    state = state.copyWith(
      phase: IenSignPhase.ready,
      signing: null,
      notice: notice,
      rosterPolling: false,
    );
  }

  /// Asks the server what landed; marks this signer signed when the provider has not
  /// already told it.
  Future<void> _reconcile() async {
    state = state.copyWith(
      phase: IenSignPhase.confirming,
      signing: null,
      notice: null,
    );
    final MeetingDocumentSigners? roster = await _readRoster(sync: true);
    if (!_alive) return;
    if (roster != null) {
      if (await _settle(roster)) return;
    }
    await _recordSignature(providerConfirmed: false);
  }

  /// This signer's signature, told to the server. [providerConfirmed] is whether the
  /// provider itself reported it (`signing_complete`); it decides what a refusal means.
  Future<void> _recordSignature({required bool providerConfirmed}) async {
    state = state.copyWith(
      phase: IenSignPhase.confirming,
      signing: null,
      notice: null,
    );
    try {
      await _signing.markSigned(
        meetingId: args.appointmentId,
        documentId: state.documentFileId,
      );
    } on Object {
      if (!_alive) return;
      if (providerConfirmed) {
        // The signature exists; only the telling failed. Say that, and let the signer
        // check again rather than sign a second time.
        state = state.copyWith(notice: IenSignNotice.recordFailed);
        await _readAndSettle();
      } else {
        // Not a claim that they signed: the server still says pending.
        _backToReady(IenSignNotice.notRecorded);
      }
      return;
    }
    await _readAndSettle();
  }

  Future<void> _readAndSettle() async {
    final MeetingDocumentSigners? roster = await _readRoster(sync: true);
    if (!_alive) return;
    if (roster != null && await _settle(roster)) return;
    _startRosterPoll();
  }

  /// Acts on a roster: signed ends the page, a decline returns to the gate.
  /// Returns whether the roster settled the page.
  Future<bool> _settle(MeetingDocumentSigners roster) async {
    state = state.copyWith(roster: roster);
    if (await _selfSigned(roster)) {
      _rosterPoll?.cancel();
      state = state.copyWith(
        phase: IenSignPhase.signed,
        rosterPolling: false,
        notice: null,
      );
      return true;
    }
    if (roster.declined) {
      _backToReady(IenSignNotice.declined);
      return true;
    }
    return false;
  }

  Future<MeetingDocumentSigners?> _readRoster({bool sync = false}) async {
    try {
      return await _signing.signers(
        meetingId: args.appointmentId,
        documentId: state.documentFileId,
        awaitProviderSync: sync,
      );
    } on Object {
      // A read that fails says nothing; the poll asks again.
      return null;
    }
  }

  /// This signer's row reads signed. Matched on the account id, then on the address.
  Future<bool> _selfSigned(MeetingDocumentSigners roster) async {
    UserProfile? profile;
    try {
      profile = await ref.read(currentProfileProvider.future);
    } on Object {
      profile = null;
    }
    if (profile == null) return false;
    DocumentSigner? mine;
    for (final DocumentSigner row in roster.signers) {
      if (row.userId.isNotEmpty && row.userId == profile.id) mine = row;
    }
    mine ??= roster.forEmail(profile.email);
    return mine?.turn == SignerTurn.signed;
  }

  void _startRosterPoll() {
    _rosterPoll?.cancel();
    _rosterTicks = 0;
    state = state.copyWith(rosterPolling: true);
    _rosterPoll = Timer.periodic(ref.read(ienSignPollIntervalProvider), (
      Timer timer,
    ) {
      unawaited(_rosterTick(timer));
    });
  }

  Future<void> _rosterTick(Timer timer) async {
    if (!_alive || state.phase != IenSignPhase.confirming || _reading) {
      return;
    }
    _reading = true;
    try {
      _rosterTicks++;
      final MeetingDocumentSigners? roster = await _readRoster();
      if (!_alive) return;
      if (roster != null && await _settle(roster)) return;
      if (_rosterTicks >= ienSignRosterPollLimit) {
        timer.cancel();
        state = state.copyWith(rosterPolling: false);
      }
    } finally {
      _reading = false;
    }
  }
}
