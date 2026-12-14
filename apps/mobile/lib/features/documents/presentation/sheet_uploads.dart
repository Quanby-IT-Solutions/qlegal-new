import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/support/support.dart';
import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_task.dart';
import 'package:mobile/features/documents/presentation/document_providers.dart';
import 'package:mobile/features/onboarding/domain/camera_permission.dart';
import 'package:mobile/features/onboarding/presentation/providers/onboarding_provider.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';
import 'package:mobile/features/request/presentation/screens/request_wizard_route.dart';

/// VD-29 v6 — one document on its way up, drawn as its own card with a progress bar.
class PendingUpload {
  const PendingUpload({
    required this.id,
    required this.name,
    required this.mimeType,
    required this.progress,
    this.failed = false,
  });

  final int id;
  final String name;
  final String mimeType;
  final double progress;
  final bool failed;

  PendingUpload copyWith({double? progress, bool? failed}) => PendingUpload(
    id: id,
    name: name,
    mimeType: mimeType,
    progress: progress ?? this.progress,
    failed: failed ?? this.failed,
  );
}

/// What asking for a source and sending it came to.
sealed class SheetUploadOutcome {
  const SheetUploadOutcome();
}

final class SheetUploadDone extends SheetUploadOutcome {
  const SheetUploadDone(this.added);

  final IntakeCompleted added;
}

/// The user backed out of the picker or the camera.
final class SheetUploadCancelled extends SheetUploadOutcome {
  const SheetUploadCancelled();
}

final class SheetUploadRejected extends SheetUploadOutcome {
  const SheetUploadRejected(this.reason, this.attemptedTotalBytes);

  final UploadRejection reason;
  final int attemptedTotalBytes;
}

final class SheetUploadFailed extends SheetUploadOutcome {
  const SheetUploadFailed();
}

final class SheetUploadSourceUnavailable extends SheetUploadOutcome {
  const SheetUploadSourceUnavailable();
}

final class SheetUploadCameraDenied extends SheetUploadOutcome {
  const SheetUploadCameraDenied();
}

/// VD-29 v6 — picks and uploads a document for the sheet, with no page of its own.
///
/// The same [DocumentIntake] the old add-document route used does the checking, sending,
/// conversion and combining, so every DOC-1 rule still applies. Progress comes from the
/// app-wide [UploadManager] stream, as the old route's progress card did (WN-220).
class SheetUploads extends Notifier<List<PendingUpload>> {
  StreamSubscription<List<UploadTask>>? _queue;
  int _nextId = 0;

  /// Files whose send is in flight, oldest first, matched to tasks by display name order.
  final List<int> _active = <int>[];

  @override
  List<PendingUpload> build() {
    ref.onDispose(() => unawaited(_queue?.cancel()));
    return const <PendingUpload>[];
  }

  static const String _step = 'document_upload';

  /// Asks for the camera permission the way the old route did (QA-DOC-1 AC5).
  Future<bool> cameraUsable() async {
    final CameraPermission permission = ref.read(cameraPermissionProvider);
    CameraPermissionStatus status = await permission.status();
    if (status == CameraPermissionStatus.notRequested) {
      status = await permission.request();
    }
    return status == CameraPermissionStatus.granted;
  }

  Future<void> openCameraSettings() =>
      ref.read(cameraPermissionProvider).openSettings();

  /// Opens [source]'s picker, then sends what was chosen. The pending card appears once a
  /// file has been chosen, and goes when the send ends.
  Future<SheetUploadOutcome> add(DocumentSource source) async {
    final DocumentIntake intake = ref.read(documentIntakeProvider);
    if (source == DocumentSource.photos && !await cameraUsable()) {
      return const SheetUploadCameraDenied();
    }
    final DocumentChoice choice = await intake.choose(source);
    final ChosenDocument file;
    switch (choice) {
      case DocumentChoiceCancelled():
        return const SheetUploadCancelled();
      case DocumentChoiceUnavailable():
        return const SheetUploadSourceUnavailable();
      case ChosenDocument chosen:
        file = chosen;
    }

    final int id = _nextId++;
    _active.add(id);
    state = <PendingUpload>[
      ...state,
      PendingUpload(
        id: id,
        name: file.displayName,
        mimeType: file.mimeType,
        progress: 0,
      ),
    ];
    _queue ??= ref.read(uploadManagerProvider).changes.listen(_onTasks);

    final IntakeOutcome outcome = await intake.take(<ChosenDocument>[file]);
    _active.remove(id);
    state = <PendingUpload>[
      for (final PendingUpload p in state)
        if (p.id != id) p,
    ];

    // SF-29: a second refused or failed upload brings help unasked.
    final SupportContextController support = ref.read(
      supportContextControllerProvider.notifier,
    );
    switch (outcome) {
      case IntakeCompleted():
        support.recordSuccess(_step);
        return SheetUploadDone(outcome);
      case IntakeRejected(:final UploadRejection reason):
        support.recordFailure(_step);
        final int attached =
            ref.read(requestDraftControllerProvider).value?.attachedBytes ?? 0;
        return SheetUploadRejected(reason, attached + file.sizeBytes);
      case IntakeCancelled():
        return const SheetUploadCancelled();
      case IntakeFailed():
        support.recordFailure(_step);
        return const SheetUploadFailed();
    }
  }

  /// Shows [upload] as a pending card. Used by widget tests to draw a send in flight.
  @visibleForTesting
  void showPending(PendingUpload upload) =>
      state = <PendingUpload>[...state, upload];

  void _onTasks(List<UploadTask> tasks) {
    if (_active.isEmpty) return;
    final List<UploadTask> live = <UploadTask>[
      for (final UploadTask t in tasks)
        if (t.state != UploadState.completed) t,
    ];
    state = <PendingUpload>[
      for (final PendingUpload p in state)
        if (_active.contains(p.id) && _active.indexOf(p.id) < live.length)
          p.copyWith(progress: live[_active.indexOf(p.id)].progress)
        else if (_active.contains(p.id))
          p.copyWith(progress: 1)
        else
          p,
    ];
  }
}

final NotifierProvider<SheetUploads, List<PendingUpload>> sheetUploadsProvider =
    NotifierProvider<SheetUploads, List<PendingUpload>>(SheetUploads.new);
