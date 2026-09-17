part of 'q_button.dart';

extension _QButtonRendering on QButton {
  Widget _buildButton(BuildContext context, ThemeData theme) {
    final Widget content = DefaultTextStyle.merge(
      style: TextStyle(
        color: _enabled
            ? _foreground(theme)
            : context.semanticColors.disabledForeground,
      ),
      child: _content(
        progressColor: _enabled
            ? _foreground(theme)
            : context.semanticColors.disabledForeground,
      ),
    );
    // NFR-REL-06: tracking lives in the shared control. Without an AnalyticsScope,
    // isolated tests and the component gallery resolve to a no-op service.
    final VoidCallback? handler = _enabled
        ? () {
            _report(context);
            onPressed!();
          }
        : null;

    return switch (variant) {
      QButtonVariant.primary => FilledButton(
        onPressed: handler,
        style: _focusStyle(context),
        child: content,
      ),
      QButtonVariant.secondary => OutlinedButton(
        onPressed: handler,
        child: content,
      ),
      QButtonVariant.tertiary => TextButton(
        onPressed: handler,
        style: _focusStyle(context),
        child: content,
      ),
      QButtonVariant.destructive => FilledButton(
        onPressed: handler,
        style: FilledButton.styleFrom(
          backgroundColor: theme.colorScheme.error,
          foregroundColor: theme.colorScheme.onError,
        ).merge(_focusStyle(context)),
        child: content,
      ),
    };
  }

  ButtonStyle _focusStyle(BuildContext context) {
    return ButtonStyle(
      foregroundColor: WidgetStateProperty.resolveWith<Color>((
        Set<WidgetState> states,
      ) {
        if (states.contains(WidgetState.disabled)) {
          return context.semanticColors.disabledForeground;
        }
        return _foreground(Theme.of(context));
      }),
      side: WidgetStateProperty.resolveWith<BorderSide>((
        Set<WidgetState> states,
      ) {
        if (!states.contains(WidgetState.focused)) return BorderSide.none;
        return BorderSide(
          color: context.semanticColors.focusRing,
          width: AppSizing.borderWidthSelected,
        );
      }),
    );
  }

  Widget _content({required Color progressColor}) {
    if (isLoading) {
      return Row(
        mainAxisSize: MainAxisSize.min,
        children: <Widget>[
          SizedBox(
            width: AppSizing.iconSm,
            height: AppSizing.iconSm,
            child: CircularProgressIndicator(
              strokeWidth: 2,
              color: progressColor,
            ),
          ),
          const SizedBox(width: AppSpacing.sm),
          Flexible(child: Text(loadingLabel!)),
        ],
      );
    }

    if (icon == null && leading == null) {
      return Text(label, textAlign: TextAlign.center);
    }

    final Widget glyph = leading != null
        ? ExcludeSemantics(child: leading!)
        : Icon(icon, size: AppSizing.iconMd);
    // `leading` is artwork that stands in *front* of the label by definition, so only a
    // plain icon can take the trailing side.
    final bool trailing = leading == null && iconAlignment == IconAlignment.end;

    return Row(
      mainAxisSize: MainAxisSize.min,
      children: <Widget>[
        if (!trailing) ...<Widget>[glyph, const SizedBox(width: AppSpacing.sm)],
        Flexible(child: Text(label)),
        if (trailing) ...<Widget>[const SizedBox(width: AppSpacing.sm), glyph],
      ],
    );
  }

  void _report(BuildContext context) {
    final AnalyticsStepContext? step = AnalyticsScope.stepOf(context);
    AnalyticsScope.serviceOf(context).log(
      AnalyticsEvent.actionTapped,
      parameters: <AnalyticsParam, AnalyticsValue>{
        ...?step?.parameters,
        AnalyticsParam.role: AnalyticsValue.token(variant.analyticsRole),
        if (analyticsAction != null)
          AnalyticsParam.action: AnalyticsValue.token(analyticsAction!),
      },
    );
  }

  Color _foreground(ThemeData theme) => switch (variant) {
    QButtonVariant.primary => theme.colorScheme.onPrimary,
    QButtonVariant.destructive => theme.colorScheme.onError,
    QButtonVariant.secondary ||
    QButtonVariant.tertiary => theme.colorScheme.primary,
  };
}
