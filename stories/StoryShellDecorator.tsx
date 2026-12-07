import { useState, type ReactNode } from 'react';
import '../src/ui/canvas-shell.css';
import { themeTokensToStyle, useCanvasTheme } from '../src/theme-bridge.ts';
import { ScPortalProvider, ScTooltipProvider } from '../src/ui/primitives.tsx';

export function StoryShellWrapper({
  children,
  padded = true,
}: {
  children: ReactNode;
  padded?: boolean;
}) {
  const theme = useCanvasTheme();
  const [portalContainer, setPortalContainer] = useState<HTMLDivElement | null>(null);

  return (
    <div
      ref={setPortalContainer}
      className="sc-shell sb-unstyled"
      data-theme={theme.mode}
      style={{
        ...themeTokensToStyle(theme),
        padding: padded ? 20 : 0,
        background: 'var(--sc-surface-elevated)',
        color: 'var(--sc-text)',
        minHeight: padded ? '100%' : undefined,
        boxSizing: 'border-box',
      }}
    >
      <ScPortalProvider value={portalContainer}>
        <ScTooltipProvider>{children}</ScTooltipProvider>
      </ScPortalProvider>
    </div>
  );
}
