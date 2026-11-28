import 'package:flutter/material.dart';

import 'package:mobile/core/a11y/semantics_defaults.dart';
import 'package:mobile/core/theme/app_tokens.dart';
import 'package:mobile/shared/widgets/widgets.dart';

/// One named section of the component gallery.
@immutable
class GallerySection {
  const GallerySection({required this.name, required this.build});

  /// The section title, and the file-name stem of its captured evidence.
  final String name;

  final WidgetBuilder build;
}

/// The component gallery — every component, in every state.
///
/// FND-1's Definition of Done requires the "token file and component gallery reviewed
/// side-by-side against Annex A **and Annex A-2**", and FR-GEN-11 requires the layout
/// rules to be "verified by an automated measurement/lint check, not by inspection alone".
///
/// Those two are the same artefact here, deliberately. The gallery is the single surface
/// that the measurement check walks, that the three-scale captures render, and that a
/// reviewer holds next to the annex sheets. A gallery that only humans look at drifts from
/// the components; a measurement fixture that nobody looks at proves the wrong things.
///
/// The strings below are gallery fixtures, not product copy — no component in the library
/// defaults a display string, so the gallery must supply them, and LOC-1's catalogue
/// governs the real ones when screens are built.
class ComponentGallery {
  const ComponentGallery._();

  static List<GallerySection> sections() => <GallerySection>[
    GallerySection(name: 'buttons', build: _buttons),
    GallerySection(name: 'cards', build: _cards),
    GallerySection(name: 'progress', build: _progress),
    GallerySection(name: 'inputs', build: _inputs),
    GallerySection(name: 'guidance', build: _guidance),
    GallerySection(name: 'status', build: _status),
    GallerySection(name: 'icons', build: _icons),
    GallerySection(name: 'navigation', build: _navigation),
    GallerySection(name: 'form-layout', build: _formLayout),
    GallerySection(name: 'confirmation', build: _confirmation),
    GallerySection(name: 'signature', build: _signature),
  ];

  /// Every section stacked, for a single full-gallery capture.
  static Widget all(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        for (final GallerySection section in sections()) ...<Widget>[
          _SectionHeading(section.name),
          section.build(context),
          const SizedBox(height: AppSpacing.xxl),
        ],
      ],
    );
  }

  static Widget _buttons(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        QButton.primary(label: 'Let’s get started', onPressed: _noop),
        const SizedBox(height: AppSpacing.md),
        QButton.primary(
          label: 'Continue',
          icon: Icons.arrow_forward,
          onPressed: _noop,
        ),
        const SizedBox(height: AppSpacing.md),
        QButton.secondary(label: 'Reschedule', onPressed: _noop),
        const SizedBox(height: AppSpacing.md),
        const QButton.tertiary(label: 'I’ll sign later', onPressed: _noop),
        const SizedBox(height: AppSpacing.md),
        // SF-08: disabled, legible, and accompanied by the reason and the way forward.
        const QButton.primary(
          label: 'Continue',
          onPressed: null,
          disabledReason:
              'Enter your email address first. We use it to send your verification link.',
        ),
        const SizedBox(height: AppSpacing.md),
        const QButton.primary(
          label: 'Sending',
          onPressed: _noop,
          isLoading: true,
          loadingLabel: 'Sending your verification link',
        ),
        const SizedBox(height: AppSizing.destructiveNeighbourSpacing),
        const QButton.destructive(label: 'Delete document', onPressed: _noop),
      ],
    );
  }

  static Widget _cards(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        const QCard(
          child: Text('A white card on the warm-gray page background.'),
        ),
        const SizedBox(height: AppSpacing.md),
        const QCard(
          tone: QCardTone.tinted,
          child: Text('A light-blue card for information.'),
        ),
        const SizedBox(height: AppSpacing.md),
        const QCard(
          tone: QCardTone.neutral,
          child: Text('A warm-gray card for a neutral grouping.'),
        ),
        const SizedBox(height: AppSpacing.md),
        const QCard(
          tone: QCardTone.hero,
          child: Text('Need a document notarized?\nStart notarization'),
        ),
        const SizedBox(height: AppSpacing.md),
        QOptionTile(
          title: 'Notarize a document',
          description: 'Upload a file from your device',
          icon: Icons.description_outlined,
          semanticLabel: 'Notarize a document. Upload a file from your device.',
          onTap: _noop,
        ),
        const SizedBox(height: AppSpacing.md),
        QCard(
          tone: QCardTone.neutral,
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: <Widget>[
              const QIllustration(
                QIllustrations.addDocument,
                height: AppSizing.illustrationSm,
                semantics: QImageSemantics.decorative(),
              ),
              const SizedBox(height: AppSpacing.md),
              Text(
                'No documents yet',
                style: Theme.of(context).textTheme.titleMedium,
              ),
              const SizedBox(height: AppSpacing.xs),
              const Text('Add a document when you are ready to begin.'),
              const SizedBox(height: AppSpacing.md),
              QButton.primary(label: 'Add document', onPressed: _noop),
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        QOptionTile(
          title: 'Authorization Letter',
          description: 'Waiting for notary',
          icon: Icons.article_outlined,
          trailing: const QStatusBadge(
            label: 'In progress',
            tone: QStatusTone.inProgress,
          ),
          semanticLabel:
              'Authorization Letter. In progress, waiting for notary.',
          onTap: _noop,
        ),
      ],
    );
  }

  static Widget _progress(BuildContext context) {
    return const Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        QStepProgressBar(
          currentStep: 1,
          totalSteps: 10,
          stepLabel: 'Step 1 of 10',
        ),
        SizedBox(height: AppSpacing.md),
        QStepProgressBar(
          currentStep: 5,
          totalSteps: 10,
          stepLabel: 'Step 5 of 10',
        ),
        SizedBox(height: AppSpacing.md),
        QStepProgressBar(
          currentStep: 10,
          totalSteps: 10,
          stepLabel: 'Step 10 of 10',
        ),
      ],
    );
  }

  static Widget _inputs(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        QTextField(
          label: 'First name',
          controller: TextEditingController(),
          hintText: 'Enter your first name',
        ),
        const SizedBox(height: AppSpacing.lg),
        const _FocusedFieldPreview(),
        const SizedBox(height: AppSpacing.lg),
        QTextField(
          label: 'Email address',
          controller: TextEditingController(text: 'sean@example'),
          helperText: 'We will send your verification link here.',
        ),
        const SizedBox(height: AppSpacing.lg),
        // The below-field error slot: icon plus message, so the state survives a
        // greyscale render (SF-07).
        QTextField(
          label: 'Email address',
          controller: TextEditingController(text: 'sean@example'),
          errorText:
              'That email address is missing a domain. It should look like name@example.com.',
        ),
        const SizedBox(height: AppSpacing.lg),
        QTextField(
          label: 'Reference number',
          controller: TextEditingController(text: 'QL-2026-0826-001'),
          enabled: false,
          disabledReason:
              'Your reference number is set when your request is created.',
        ),
      ],
    );
  }

  static Widget _guidance(BuildContext context) {
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        // No Qee artwork: the approved asset set is Annex E open item #13 and DES-10
        // forbids drawing a stand-in. The slot renders correctly without one.
        const QGuidanceSlot(
          title: 'Hi! I’m Qee.',
          message:
              'I’ll guide you through QLegal. You don’t need to be tech-savvy.',
        ),
        const SizedBox(height: AppSpacing.md),
        const QCheckmarkList(
          semanticsLabel: 'Tips for a good photo of your ID',
          items: <QCheckmarkItem>[
            QCheckmarkItem(text: 'Make sure all corners are visible'),
            QCheckmarkItem(
              text: 'Avoid glare and shadows',
              state: QCheckmarkState.blocked,
            ),
            QCheckmarkItem(
              text: 'Make sure text is readable',
              state: QCheckmarkState.pending,
            ),
          ],
        ),
        const SizedBox(height: AppSpacing.md),
        QBackControl(label: 'Back to your name', onPressed: _noop),
      ],
    );
  }

  static Widget _status(BuildContext context) {
    return const Wrap(
      spacing: AppSpacing.xs,
      runSpacing: AppSpacing.xs,
      children: <Widget>[
        QStatusBadge(label: 'Upcoming', tone: QStatusTone.neutral),
        QStatusBadge(label: 'In progress', tone: QStatusTone.inProgress),
        QStatusBadge(label: 'Completed', tone: QStatusTone.success),
        QStatusBadge(label: 'Action needed', tone: QStatusTone.warning),
        QStatusBadge(label: 'Could not upload', tone: QStatusTone.error),
      ],
    );
  }

  static Widget _icons(BuildContext context) {
    return const Wrap(
      spacing: AppSpacing.md,
      runSpacing: AppSpacing.md,
      children: <Widget>[
        _IconPreview(asset: QIcons.home, label: 'Home outline'),
        _IconPreview(asset: QIcons.homeFilled, label: 'Home filled'),
        _IconPreview(asset: QIcons.documents, label: 'Documents outline'),
        _IconPreview(asset: QIcons.documentsFilled, label: 'Documents filled'),
        _IconPreview(asset: QIcons.notifications, label: 'Notifications'),
        _IconPreview(asset: QIcons.help, label: 'Help'),
        _IconPreview(asset: QIcons.notary, label: 'Notary'),
        _IconPreview(asset: QIcons.signedDocument, label: 'Signed document'),
      ],
    );
  }

  /// The Annex A-2 destination set. Open item #25 may add a fifth; see [QNavBar].
  static List<QNavDestination> annexA2Destinations() => const <QNavDestination>[
    QNavDestination(
      label: 'Home',
      icon: Icons.home_outlined,
      selectedIcon: Icons.home,
      routeName: 'home',
    ),
    QNavDestination(
      label: 'Documents',
      icon: Icons.description_outlined,
      selectedIcon: Icons.description,
      routeName: 'documents',
    ),
    QNavDestination(
      label: 'Notifications',
      icon: Icons.notifications_outlined,
      selectedIcon: Icons.notifications,
      routeName: 'notifications',
    ),
    QNavDestination(
      label: 'Help',
      icon: Icons.help_outline,
      selectedIcon: Icons.help,
      routeName: 'help',
    ),
  ];

  static Widget _navigation(BuildContext context) {
    return QNavBar(
      destinations: annexA2Destinations(),
      selectedIndex: 0,
      onDestinationSelected: (int _) {},
    );
  }

  static Widget _formLayout(BuildContext context) {
    return SizedBox(
      height: AppLayout.maxContentWidth,
      child: QFormLayout(
        primaryAction: QButton.primary(label: 'Continue', onPressed: _noop),
        secondaryAction: QButton.tertiary(
          label: 'Go back',
          onPressed: _noop,
          fullWidth: true,
        ),
        children: <Widget>[
          Text(
            'Review your details',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: AppSpacing.xl),
          const Text(
            'Form content remains scrollable while both actions stay reachable.',
          ),
        ],
      ),
    );
  }

  static Widget _confirmation(BuildContext context) {
    return const QConfirmationDialog(
      title: 'Delete Authorization Letter?',
      consequence:
          'This cannot be undone. You would need to upload the document again before requesting notarization.',
      confirmLabel: 'Delete document',
      cancelLabel: 'Keep document',
    );
  }

  static Widget _signature(BuildContext context) {
    return QSignaturePad(
      controller: QSignatureController(),
      instruction: 'Sign inside the box using your finger.',
      clearLabel: 'Clear and start again',
      confirmLabel: 'Use this signature',
      emptyConfirmReason: 'Draw your signature in the box above first.',
      semanticLabel: 'Signature area',
      tapAlternative: const QTapEquivalent(
        label: 'Type my signature instead',
        onTap: _noop,
      ),
      onConfirmed: (QSignature _) {},
    );
  }

  static void _noop() {}
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading(this.name);

  final String name;

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(bottom: AppSpacing.md),
      child: Text(name, style: Theme.of(context).textTheme.headlineSmall),
    );
  }
}

class _FocusedFieldPreview extends StatefulWidget {
  const _FocusedFieldPreview();

  @override
  State<_FocusedFieldPreview> createState() => _FocusedFieldPreviewState();
}

class _FocusedFieldPreviewState extends State<_FocusedFieldPreview> {
  final TextEditingController _controller = TextEditingController();
  final FocusNode _focusNode = FocusNode();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((Duration _) {
      if (mounted) _focusNode.requestFocus();
    });
  }

  @override
  void dispose() {
    _controller.dispose();
    _focusNode.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    return QTextField(
      label: 'Focused email address',
      controller: _controller,
      focusNode: _focusNode,
      helperText: 'The focus boundary remains visible around the field.',
    );
  }
}

class _IconPreview extends StatelessWidget {
  const _IconPreview({required this.asset, required this.label});

  final String asset;
  final String label;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: AppSizing.illustrationMd,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        // Start-aligned so a short caption such as "Help" is painted on a whole
        // pixel. Centering it in a 112px cell puts it at x=201.7, where fringe
        // pixels outnumber the ink and the contrast guideline reports the
        // antialiased mid-tone (#A1A8B2) instead of the actual secondary ink.
        crossAxisAlignment: CrossAxisAlignment.start,
        children: <Widget>[
          QIcon(asset, size: AppSizing.iconLg),
          const SizedBox(height: AppSpacing.xxs),
          Text(
            label,
            textAlign: TextAlign.center,
            style: Theme.of(context).textTheme.bodySmall,
          ),
        ],
      ),
    );
  }
}
