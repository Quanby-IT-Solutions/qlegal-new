import 'dart:async';

import 'package:flutter/gestures.dart';
import 'package:flutter/material.dart';

import 'package:mobile/core/l10n/l10n.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';

import 'package:mobile/core/theme/app_colors.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/features/enp/presentation/templates/template_controller.dart';
import 'package:mobile/features/enp/presentation/templates/template_model.dart';
import 'package:mobile/features/enp/presentation/templates/template_save_use.dart';
import 'package:mobile/features/enp/presentation/templates/templates_strings.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// Paper-style preview of the filled document (spec §4.6 C, mockup 08b). Filled values are
/// tinted blue with a primary underline, empty blanks warning-tinted with a dashed
/// underline; tapping either pops this page with the field key so the form jumps to it.
class TemplatePreviewScreen extends ConsumerStatefulWidget {
  const TemplatePreviewScreen({
    super.key,
    required this.info,
    required this.controller,
    this.canSave = true,
    this.blocks,
    this.title,
  });

  final TemplateInfo info;
  final TemplateFillController controller;
  final bool canSave;

  /// A fixed document (the sample preview); the live controller wording otherwise.
  final List<DocBlock>? blocks;
  final String? title;

  @override
  ConsumerState<TemplatePreviewScreen> createState() =>
      _TemplatePreviewScreenState();
}

class _TemplatePreviewScreenState extends ConsumerState<TemplatePreviewScreen> {
  AppL10n get l10n => context.l10n;

  bool _fullPage = false;
  bool _listOpen = false;

  List<DocBlock> get _blocks =>
      widget.blocks ??
      widget.controller.spec.document(widget.controller.values);

  void _jump(String key) {
    if (widget.blocks != null) return;
    Navigator.of(context).pop(key);
  }

  @override
  Widget build(BuildContext context) {
    final l10n = context.l10n;
    final ThemeData theme = Theme.of(context);
    final List<DocBlock> blocks = _blocks;
    final List<FieldSeg> empty = emptyBlanks(blocks);
    return Scaffold(
      backgroundColor: Colors.white,
      body: SafeArea(
        child: Column(
          children: <Widget>[
            Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.xs,
                AppSpacing.xs,
                AppSpacing.sm,
                0,
              ),
              child: Row(
                children: <Widget>[
                  IconButton(
                    key: const Key('tpl-preview-back'),
                    tooltip: MaterialLocalizations.of(
                      context,
                    ).backButtonTooltip,
                    icon: const Icon(Icons.arrow_back),
                    onPressed: () => Navigator.of(context).pop(),
                  ),
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                        widget.title ?? TemplatesStrings.previewTitle(l10n),
                        style: theme.textTheme.titleLarge?.copyWith(
                          color: AppPalette.navy,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ),
                  PopupMenuButton<String>(
                    key: const Key('tpl-preview-menu'),
                    tooltip: TemplatesStrings.moreTooltip(l10n),
                    icon: const Icon(Icons.more_vert),
                    onSelected: (String v) =>
                        setState(() => _fullPage = !_fullPage),
                    itemBuilder: (BuildContext c) => <PopupMenuEntry<String>>[
                      PopupMenuItem<String>(
                        value: 'fit',
                        child: Text(
                          _fullPage
                              ? TemplatesStrings.fitWidth(l10n)
                              : TemplatesStrings.showFullPage(l10n),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ),
            Expanded(
              child: ColoredBox(
                color: theme.colorScheme.surfaceContainer,
                child: ListView(
                  key: const Key('tpl-preview-scroll'),
                  padding: const EdgeInsets.all(AppSpacing.md),
                  children: <Widget>[
                    if (widget.blocks == null) _banner(theme, empty),
                    if (widget.blocks == null && _listOpen && empty.isNotEmpty)
                      _emptyList(theme, empty),
                    const SizedBox(height: AppSpacing.sm),
                    Semantics(
                      container: true,
                      label:
                          '${TemplatesStrings.previewAlt(l10n)}: ${plainText(blocks)}',
                      child: ExcludeSemantics(
                        child: _Paper(
                          blocks: blocks,
                          onJump: _jump,
                          fullPage: _fullPage,
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
            if (widget.blocks == null)
              QStickyFooter(
                children: <Widget>[
                  FilledButton(
                    key: const Key('tpl-save-use'),
                    style: FilledButton.styleFrom(
                      minimumSize: const Size.fromHeight(
                        AppSizing.actionHeight,
                      ),
                    ),
                    onPressed: () => unawaited(
                      showTemplateSaveUseSheet(
                        context,
                        ref,
                        widget.controller,
                        widget.info,
                      ),
                    ),
                    child: Text(TemplatesStrings.saveAndUse(l10n)),
                  ),
                ],
              ),
          ],
        ),
      ),
    );
  }

  Widget _banner(ThemeData theme, List<FieldSeg> empty) {
    final bool any = empty.isNotEmpty;
    return Material(
      color: any
          ? AppSemanticColors.warningContainer
          : AppSemanticColors.successContainer,
      borderRadius: BorderRadius.circular(AppRadius.card),
      child: InkWell(
        key: const Key('tpl-empty-banner'),
        borderRadius: BorderRadius.circular(AppRadius.card),
        onTap: any ? () => setState(() => _listOpen = !_listOpen) : null,
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Row(
            children: <Widget>[
              Icon(
                any ? Icons.edit_outlined : Icons.check_circle_outline,
                color: const Color(0xFF7A3A06),
              ),
              const SizedBox(width: AppSpacing.sm),
              Expanded(
                child: Text.rich(
                  TextSpan(
                    children: <InlineSpan>[
                      TextSpan(
                        text: TemplatesStrings.emptyFields(l10n, empty.length),
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      if (any)
                        TextSpan(text: TemplatesStrings.emptyFieldsHint(l10n)),
                    ],
                  ),
                  style: theme.textTheme.bodyMedium?.copyWith(
                    color: const Color(0xFF7A3A06),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  /// Text alternative to tapping a blank: the empty fields as a list.
  Widget _emptyList(ThemeData theme, List<FieldSeg> empty) => Padding(
    padding: const EdgeInsets.only(top: AppSpacing.sm),
    child: Wrap(
      spacing: AppSpacing.xs,
      runSpacing: AppSpacing.xs,
      children: <Widget>[
        for (final FieldSeg s in empty)
          ActionChip(
            key: Key('tpl-empty-${s.fieldKey}'),
            label: Text(_labelFor(s)),
            onPressed: () => _jump(s.fieldKey),
          ),
      ],
    ),
  );

  String _labelFor(FieldSeg s) {
    final String root = s.fieldKey.split('.').first;
    for (final TField f in widget.controller.spec.allFields) {
      if (f.key == root || s.fieldKey.endsWith('.${f.key}')) return f.label;
    }
    return s.fallback;
  }
}

class _Paper extends StatelessWidget {
  const _Paper({
    required this.blocks,
    required this.onJump,
    required this.fullPage,
  });
  final List<DocBlock> blocks;
  final ValueChanged<String> onJump;
  final bool fullPage;

  @override
  Widget build(BuildContext context) {
    final Widget page = DecoratedBox(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(AppRadius.card),
      ),
      child: Padding(
        padding: EdgeInsets.all(fullPage ? 56 : AppSpacing.md),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: <Widget>[
            for (final DocBlock b in blocks)
              _BlockText(block: b, onJump: onJump),
          ],
        ),
      ),
    );
    if (!fullPage) {
      return InteractiveViewer(
        minScale: 1,
        maxScale: 3,
        panEnabled: false,
        child: page,
      );
    }
    return FittedBox(
      fit: BoxFit.fitWidth,
      alignment: Alignment.topCenter,
      child: SizedBox(width: 612, child: page),
    );
  }
}

class _BlockText extends StatefulWidget {
  const _BlockText({required this.block, required this.onJump});
  final DocBlock block;
  final ValueChanged<String> onJump;

  @override
  State<_BlockText> createState() => _BlockTextState();
}

class _BlockTextState extends State<_BlockText> {
  AppL10n get l10n => context.l10n;

  final List<TapGestureRecognizer> _taps = <TapGestureRecognizer>[];

  void _disposeTaps() {
    for (final TapGestureRecognizer t in _taps) {
      t.dispose();
    }
    _taps.clear();
  }

  @override
  void dispose() {
    _disposeTaps();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final DocBlock b = widget.block;
    if (b.style == DocStyle.spacer) return const SizedBox(height: 12);
    if (b.style == DocStyle.table) return _table(b);
    _disposeTaps();
    final double size = switch (b.style) {
      DocStyle.title => 16,
      DocStyle.small => 12,
      _ => 14,
    };
    final TextStyle base = TextStyle(
      fontFamily: 'Times New Roman',
      fontFamilyFallback: const <String>['Times', 'serif'],
      fontSize: size,
      height: 1.5,
      color: Colors.black,
    );
    final List<InlineSpan> spans = <InlineSpan>[
      if (b.style == DocStyle.indent) const TextSpan(text: '\u2003\u2003'),
      for (final Seg s in b.segs) _span(s),
    ];
    final TextAlign align = switch (b.style) {
      DocStyle.title || DocStyle.heading || DocStyle.center => TextAlign.center,
      DocStyle.signature || DocStyle.small => TextAlign.left,
      _ => TextAlign.justify,
    };
    final EdgeInsets pad = switch (b.style) {
      DocStyle.item => const EdgeInsets.only(left: 24, bottom: 8),
      DocStyle.quote => const EdgeInsets.fromLTRB(24, 0, 24, 8),
      DocStyle.signature => const EdgeInsets.only(top: 18, bottom: 4),
      DocStyle.title => const EdgeInsets.only(top: 8, bottom: 12),
      DocStyle.small => const EdgeInsets.only(bottom: 4),
      _ => const EdgeInsets.only(bottom: 8),
    };
    return Padding(
      padding: pad,
      child: Text.rich(
        TextSpan(children: spans, style: base),
        textAlign: align,
      ),
    );
  }

  Widget _table(DocBlock b) {
    _disposeTaps();
    final List<DocRow> rows = b.rows ?? const <DocRow>[];
    if (rows.isEmpty) return const SizedBox.shrink();
    final int cols = rows.fold<int>(
      0,
      (int m, DocRow r) => r.length > m ? r.length : m,
    );
    final TextStyle base = const TextStyle(
      fontFamily: 'Times New Roman',
      fontFamilyFallback: <String>['Times', 'serif'],
      fontSize: 11,
      height: 1.35,
      color: Colors.black,
    );
    return Padding(
      padding: const EdgeInsets.only(bottom: 12),
      child: Table(
        border: TableBorder.all(color: Colors.black, width: 0.6),
        defaultVerticalAlignment: TableCellVerticalAlignment.middle,
        children: <TableRow>[
          for (int r = 0; r < rows.length; r++)
            TableRow(
              decoration: r == 0
                  ? const BoxDecoration(color: Color(0xFFF3F3F3))
                  : null,
              children: <Widget>[
                for (int c = 0; c < cols; c++)
                  Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 6,
                      vertical: 5,
                    ),
                    child: Text.rich(
                      TextSpan(
                        style: base,
                        children: <InlineSpan>[
                          for (final Seg s
                              in (c < rows[r].length
                                  ? rows[r][c]
                                  : const <Seg>[]))
                            _span(s),
                        ],
                      ),
                    ),
                  ),
              ],
            ),
        ],
      ),
    );
  }

  InlineSpan _span(Seg s) {
    switch (s) {
      case TextSeg():
        return TextSpan(
          text: s.text,
          style: TextStyle(
            fontWeight: s.bold ? FontWeight.w700 : null,
            fontStyle: s.italic ? FontStyle.italic : null,
          ),
        );
      case FieldSeg():
        final TapGestureRecognizer tap = TapGestureRecognizer()
          ..onTap = () => widget.onJump(s.fieldKey);
        _taps.add(tap);
        final bool empty = s.isEmpty;
        return TextSpan(
          text: s.shown,
          recognizer: tap,
          semanticsLabel: s.shown,
          style: TextStyle(
            fontWeight: s.bold ? FontWeight.w700 : null,
            backgroundColor: empty
                ? AppSemanticColors.warningContainer
                : AppSemanticColors.infoContainer,
            color: empty ? const Color(0xFF7A3A06) : AppPalette.navy,
            decoration: TextDecoration.underline,
            decorationStyle: empty
                ? TextDecorationStyle.dashed
                : TextDecorationStyle.solid,
            decorationColor: empty
                ? AppSemanticColors.warning
                : AppPalette.royalBlue,
          ),
        );
    }
  }
}
