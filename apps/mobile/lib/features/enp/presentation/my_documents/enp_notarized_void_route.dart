import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/shell/shell.dart';
import 'package:mobile/features/delivery/domain/certified_copy.dart';
import 'package:mobile/features/delivery/presentation/screens/certified_copy_route.dart';
import 'package:mobile/features/delivery/presentation/screens/request_void_screen.dart';

/// The void request for one notarized document, wired to
/// `POST /signed/documents/void-request`. Pops `true` once the server has it.
///
/// The same wiring `NotarizedDocumentSection` uses for a client; kept here because that
/// route is private to its file.
class EnpNotarizedVoidRoute extends ConsumerStatefulWidget {
  const EnpNotarizedVoidRoute({super.key, required this.record});

  final SignedDocumentRecord record;

  @override
  ConsumerState<EnpNotarizedVoidRoute> createState() =>
      _EnpNotarizedVoidRouteState();
}

class _EnpNotarizedVoidRouteState extends ConsumerState<EnpNotarizedVoidRoute> {
  bool _submitting = false;
  String? _failure;

  @override
  Widget build(BuildContext context) => RequestVoidScreen(
    documentTitle: widget.record.documentTitle,
    isSubmitting: _submitting,
    failure: _failure,
    onBack: () => Navigator.of(context).pop(false),
    onSubmit: (String reason) => _submit(reason),
  );

  Future<void> _submit(String reason) async {
    if (_submitting) return;
    setState(() {
      _submitting = true;
      _failure = null;
    });
    try {
      await ref
          .read(certifiedCopyClientProvider)
          .requestVoid(
            appointmentId: widget.record.appointmentId,
            documentFileId: widget.record.documentFileId,
            reason: reason,
          );
      if (!mounted) return;
      Navigator.of(context).pop(true);
    } on Object catch (error) {
      if (!mounted) return;
      setState(() {
        _submitting = false;
        _failure = FailureCopy.of(context.l10n, FailureMapper.map(error)).body;
      });
    }
  }
}
