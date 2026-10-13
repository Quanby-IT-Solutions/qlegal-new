import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:url_launcher/url_launcher.dart';

import 'package:mobile/features/liveness/presentation/daily_liveness_controller.dart';
import 'package:mobile/features/session/data/device_location.dart';
import 'package:mobile/features/session/data/ien_attestation_client.dart';
import 'package:mobile/features/session/data/ien_signing_client.dart';
import 'package:mobile/features/session/data/location_pipeline.dart';
import 'package:mobile/features/session/data/presence_client.dart';
import 'package:mobile/features/session/domain/readiness_check.dart';
import 'package:mobile/features/session/domain/session_appointment.dart';
import 'package:mobile/features/session/presentation/screens/notarial_session_route.dart';
import 'package:mobile/features/session/presentation/screens/session_lobby_route.dart';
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

/// What happens when the gate is open and the signing link is in hand.
///
/// **The seam for PAL-135.** Signing inside the app replaces this provider's value with a
/// function that opens the in-app signing view for [IenSignReady.signUrl]. Everything
/// before it (lock, statement, liveness, location, presence) stays as it is. Returns
/// whether the signing surface opened.
typedef IenSignHandOff = Future<bool> Function(IenSignReady ready);

/// Until PAL-135, the hand-off is the path that existed before this page: open the signing
/// link in the browser.
final Provider<IenSignHandOff> ienSignHandOffProvider =
    Provider<IenSignHandOff>(
      (Ref ref) =>
          (IenSignReady ready) => launchUrl(
            Uri.parse(ready.signUrl),
            mode: LaunchMode.externalApplication,
          ),
    );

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
}

enum IenLivenessStatus { checking, done, missing, refused }

enum IenLocationStatus { idle, checking, verified, failed, unknown }

const Object _unset = Object();

@immutable
class IenSignState {
  const IenSignState({
    this.phase = IenSignPhase.loading,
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
  });

  final IenSignPhase phase;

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
  }) => IenSignState(
    phase: phase ?? this.phase,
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
    });
    ref.listen<AsyncValue<DailyLiveness>>(dailyLivenessControllerProvider, (
      AsyncValue<DailyLiveness>? _,
      AsyncValue<DailyLiveness> next,
    ) {
      _onLiveness(next);
    });
    Future<void>.microtask(_load);
    return IenSignState(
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
    state = const IenSignState();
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

  /// Records the statement, fetches the signing link and hands it on.
  Future<void> continueToSigning() async {
    final IenSignState s = state;
    if (s.phase != IenSignPhase.ready || s.handingOff) return;
    state = s.copyWith(
      handingOff: true,
      handOffFailed: false,
      handOffError: null,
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
      final SigningStep step = await ref
          .read(ienSigningClientProvider)
          .appointmentSignUrl(
            appointmentId: args.appointmentId,
            documentFileId: s.documentFileId,
            role: args.role,
          );
      if (!step.canOpen) {
        if (_alive) {
          state = state.copyWith(handingOff: false, handOffFailed: true);
        }
        return;
      }
      final bool opened = await ref.read(ienSignHandOffProvider)(
        IenSignReady(
          appointmentId: args.appointmentId,
          documentFileId: s.documentFileId,
          role: args.role,
          signUrl: step.signUrl!,
        ),
      );
      if (_alive) {
        state = state.copyWith(handingOff: false, handOffFailed: !opened);
      }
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
}
