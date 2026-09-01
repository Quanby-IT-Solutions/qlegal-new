import 'package:flutter/material.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:riverpod_annotation/riverpod_annotation.dart';

import 'package:mobile/features/documents/data/document_intake.dart';
import 'package:mobile/features/documents/data/document_picker.dart';
import 'package:mobile/features/documents/domain/capture_session.dart';
import 'package:mobile/features/documents/domain/document_source.dart';
import 'package:mobile/features/documents/domain/upload_constraints.dart';
import 'package:mobile/features/documents/presentation/screens/add_document_screen.dart';
import 'package:mobile/features/documents/presentation/screens/capture_pages_screen.dart';
import 'package:mobile/features/documents/presentation/screens/document_list_route.dart';

part 'add_document_route.g.dart';

/// The platform pickers (DOC-1).
@Riverpod(keepAlive: true)
DocumentPicker documentPicker(Ref ref) => const PlatformDocumentPicker();

/// **The limit is stated only when one is configured** — Annex E open item #8 owns the
/// client-facing size, and `UploadConstraints.undecided()` is what says so rather than
/// guessing. The type list is transcribed from the server's own bucket rules.
@Riverpod(keepAlive: true)
DocumentIntake documentIntake(Ref ref) => DocumentIntake(
  picker: ref.watch(documentPickerProvider),
  uploads: ref.watch(uploadManagerProvider),
  constraints: const UploadConstraints.undecided(),
);

/// Adding a document, from the three routes through to a `fileObjectId` (DOC-1, FR-DOC-01).
///
/// **One route hosting two screens**, because photographing a document is not a different
/// destination — it is the same task still in progress. A separate router entry would let
/// a user land mid-capture from a deep link with no pages and no way back to the choice.
class AddDocumentRoute extends ConsumerStatefulWidget {
  const AddDocumentRoute({
    super.key,
    required this.onBack,
    required this.onAdded,
  });

  final VoidCallback onBack;

  /// Called once the server has an id for every page.
  final void Function(IntakeCompleted added) onAdded;

  @override
  ConsumerState<AddDocumentRoute> createState() => _AddDocumentRouteState();
}

class _AddDocumentRouteState extends ConsumerState<AddDocumentRoute> {
  UploadRejection? _rejection;
  bool _busy = false;

  /// Non-null once the user is photographing pages.
  CaptureSession? _session;

  /// The chosen file behind each captured page, keyed by page id.
  ///
  /// [CapturedPage] carries a path and nothing else, and the constraints need a type and a
  /// size. Held beside the session rather than widening the domain type, which the capture
  /// screen and its tests are written against.
  final Map<String, ChosenDocument> _pageFiles = <String, ChosenDocument>{};

  DocumentIntake get _intake => ref.read(documentIntakeProvider);

  Future<void> _choose(DocumentSource source) async {
    if (source == DocumentSource.photos) {
      setState(() {
        _rejection = null;
        _session = const CaptureSession.empty();
      });
      await _addPage();
      return;
    }

    setState(() {
      _rejection = null;
      _busy = true;
    });
    final DocumentChoice choice = await _intake.choose(source);
    if (!mounted) return;
    setState(() => _busy = false);

    switch (choice) {
      case DocumentChoiceCancelled():
        // Nothing to say. The user is back on the choices, which is where they were.
        break;
      case DocumentChoiceUnavailable():
        _report(context.l10n.docSourceUnavailable);
      case ChosenDocument file:
        await _finish(<ChosenDocument>[file]);
    }
  }

  Future<void> _addPage() async {
    final DocumentChoice choice = await _intake.choose(DocumentSource.photos);
    if (!mounted) return;
    switch (choice) {
      case DocumentChoiceCancelled():
        // Backing out of the camera on the first page leaves an empty session, which is a
        // capture that never started — so the choices come back rather than an empty list.
        if ((_session?.pages ?? const <CapturedPage>[]).isEmpty) {
          setState(() => _session = null);
        }
      case DocumentChoiceUnavailable():
        setState(() => _session = null);
        _report(context.l10n.docSourceUnavailable);
      case ChosenDocument file:
        final String id = '${file.path}#${_pageFiles.length}';
        setState(() {
          _pageFiles[id] = file;
          _session = (_session ?? const CaptureSession.empty()).add(
            CapturedPage(id: id, path: file.path),
          );
        });
    }
  }

  Future<void> _finish(List<ChosenDocument> files) async {
    setState(() => _busy = true);
    final IntakeOutcome outcome = await _intake.take(files);
    if (!mounted) return;
    setState(() => _busy = false);

    switch (outcome) {
      case IntakeCompleted():
        widget.onAdded(outcome);
      case IntakeRejected(:final UploadRejection reason):
        // Back to the choices with the reason still on screen (FR-DOC-03).
        setState(() {
          _rejection = reason;
          _session = null;
          _pageFiles.clear();
        });
      case IntakeCancelled():
        break;
      case IntakeFailed():
        // The picker worked and the send did not — a different sentence, because "try
        // another way to add it" is wrong advice for a file that was accepted.
        _report(context.l10n.docUploadFailedLabel);
    }
  }

  void _report(String message) {
    if (!mounted) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }

  @override
  Widget build(BuildContext context) {
    final CaptureSession? session = _session;
    if (session != null) {
      return CapturePagesScreen(
        session: session,
        onAddPage: _busy ? () {} : () => _addPage(),
        onRetake: (String id) async {
          final DocumentChoice choice = await _intake.choose(
            DocumentSource.photos,
          );
          if (!mounted || choice is! ChosenDocument) return;
          setState(() {
            _pageFiles[id] = choice;
            _session = session.retake(
              id,
              CapturedPage(id: id, path: choice.path),
            );
          });
        },
        onRemove: (String id) => setState(() {
          _pageFiles.remove(id);
          _session = session.remove(id);
        }),
        onMoveUp: (String id) => setState(() => _session = session.moveUp(id)),
        onMoveDown: (String id) =>
            setState(() => _session = session.moveDown(id)),
        onDone: () => _finish(<ChosenDocument>[
          for (final CapturedPage page in session.pages)
            if (_pageFiles[page.id] case final ChosenDocument file) file,
        ]),
        onBack: () => setState(() {
          _session = null;
          _pageFiles.clear();
        }),
      );
    }

    return AddDocumentScreen(
      onChoose: _busy ? (DocumentSource _) {} : _choose,
      onBack: widget.onBack,
      rejection: _rejection,
    );
  }
}
