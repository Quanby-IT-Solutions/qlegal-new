import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/navigation/page_transitions.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';

/// How a plotting visit ended.
enum PlotterResult {
  /// The QSIGN plotting page finished and moved off itself. Whether the fields were
  /// completed is the server's to say: the caller re-reads it.
  finished,

  /// The notary closed the page. The fields saved so far are still saved.
  closed,
}

/// How a screen opens the plotter. A provider so a test can answer without a web view.
typedef PlotterRunner =
    Future<PlotterResult> Function(BuildContext context, Uri page);

final Provider<PlotterRunner> plotterRunnerProvider = Provider<PlotterRunner>(
  (Ref ref) => runPlotter,
);

/// Opens the QSIGN plotting page full screen (`/appointments/:id/qsign-plot`).
///
/// **The page saves and completes the fields itself**, so nothing is recorded here and
/// no "did you send it?" question is asked: the caller re-reads the document's status
/// either way.
Future<PlotterResult> runPlotter(BuildContext context, Uri page) async {
  final PlotterResult? result = await Navigator.of(context).push<PlotterResult>(
    QPage.imperative<PlotterResult>(
      fullscreenDialog: true,
      builder: (BuildContext plotContext) => Scaffold(
        body: SessionSigningSheet(
          title: plotContext.l10n.enpSessionDocsPlotFields,
          isPlotting: true,
          page: page,
          refusal: null,
          onFinished: () =>
              Navigator.of(plotContext).pop(PlotterResult.finished),
          onClose: () => Navigator.of(plotContext).pop(PlotterResult.closed),
        ),
      ),
    ),
  );
  return result ?? PlotterResult.closed;
}
