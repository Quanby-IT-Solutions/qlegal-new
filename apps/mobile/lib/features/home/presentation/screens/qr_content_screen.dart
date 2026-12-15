import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:mobile/core/theme/app_colors.dart';

/// Client home redesign: what a scanned QR says, when it opens nothing in the app.
class QrContentScreen extends StatefulWidget {
  const QrContentScreen({super.key, required this.content});

  final String content;

  @override
  State<QrContentScreen> createState() => _QrContentScreenState();
}

class _QrContentScreenState extends State<QrContentScreen> {
  bool _copied = false;

  Future<void> _copy() async {
    await Clipboard.setData(ClipboardData(text: widget.content));
    if (mounted) setState(() => _copied = true);
  }

  @override
  Widget build(BuildContext context) {
    final ThemeData theme = Theme.of(context);
    final AppL10n l10n = context.l10n;
    return Scaffold(
      key: const Key('qr-content-screen'),
      appBar: AppBar(title: Text(l10n.qrContentTitle)),
      body: SafeArea(
        child: ListView(
          padding: const EdgeInsets.all(20),
          children: <Widget>[
            Text(l10n.qrContentBody, style: theme.textTheme.bodyMedium),
            const SizedBox(height: 12),
            Container(
              padding: const EdgeInsets.all(16),
              decoration: BoxDecoration(
                color: AppPalette.warmGray,
                borderRadius: BorderRadius.circular(16),
              ),
              child: SelectableText(
                widget.content,
                key: const Key('qr-content-text'),
                style: theme.textTheme.bodyLarge,
              ),
            ),
            const SizedBox(height: 16),
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: OutlinedButton.icon(
                key: const Key('qr-content-copy'),
                style: OutlinedButton.styleFrom(shape: const StadiumBorder()),
                onPressed: _copy,
                icon: Icon(_copied ? Icons.check : Icons.copy, size: 18),
                label: Text(
                  _copied ? l10n.qrContentCopied : l10n.qrContentCopy,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
