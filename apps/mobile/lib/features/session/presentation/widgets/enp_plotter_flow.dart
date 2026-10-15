import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/features/session/data/docusign_return.dart';
import 'package:mobile/features/session/data/enp_session_documents.dart';
import 'package:mobile/features/session/presentation/widgets/session_signing_sheet.dart';
import 'package:mobile/core/navigation/page_transitions.dart';

/// How a plotting visit ended.
enum PlotterResult {
  /// The notary sent the document from the plotter, or said so when asked.
  confirmed,

  /// The provider reported a save, cancel or discard. Nothing is recorded.
  closedWithoutSending,

  /// The notary closed the plotter and said the fields are not placed yet.
  notConfirmed,
}

/// How a screen opens the plotter. A provider so a test can answer without a web view.
typedef PlotterRunner =
    Future<PlotterResult> Function(BuildContext context, String link);

final plotterRunnerProvider = Provider<PlotterRunner>((ref) => runPlotter);

/// Opens the signing provider's plotter full screen and works out how it ended.
///
/// **One path for the video room's panel and the in-person preparation screen.** The rule
/// that a save, cancel or discard must never send the envelope via `plot-complete` lives
/// here once. The caller records `plot-complete` only on [PlotterResult.confirmed].
Future<PlotterResult> runPlotter(BuildContext context, String link) async {
  final returned = await Navigator.of(context).push<String>(
    QPage.imperative<String>(
      fullscreenDialog: true,
      builder: (plotContext) => Scaffold(
        body: SessionSigningSheet(
          title: plotContext.l10n.enpSessionDocsPlotFields,
          isPlotting: true,
          signUrl: link,
          refusal: null,
          onOutcome: (_) {},
          onProviderReturn: (url) => Navigator.of(plotContext).pop(url),
          onClose: () => Navigator.of(plotContext).pop(),
        ),
      ),
    ),
  );
  if (!context.mounted) return PlotterResult.notConfirmed;
  final ending = returned == null ? null : DocusignReturn.parse(returned);
  if (ending?.event != null && !plotReturnSent(returned!)) {
    return PlotterResult.closedWithoutSending;
  }
  final sent = returned != null && plotReturnSent(returned);
  final confirm =
      sent ||
      await showDialog<bool>(
            context: context,
            builder: (ctx) => AlertDialog(
              title: Text(ctx.l10n.enpSessionDocsConfirmPlotTitle),
              content: Text(ctx.l10n.enpSessionDocsConfirmPlotBody),
              actions: [
                TextButton(
                  onPressed: () => Navigator.pop(ctx, false),
                  child: Text(ctx.l10n.enpSessionDocsNotYet),
                ),
                FilledButton(
                  onPressed: () => Navigator.pop(ctx, true),
                  child: Text(ctx.l10n.enpSessionDocsYesSent),
                ),
              ],
            ),
          ) ==
          true;
  return confirm ? PlotterResult.confirmed : PlotterResult.notConfirmed;
}
