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
  const styleTokens = themeTokensToStyle(theme);

  return (
    <>
      <style>{`
        html,
        body,
        #storybook-root {
          margin: 0 !important;
          padding: 0 !important;
          width: 100%;
          min-height: 100vh;
          background: ${theme.surfaceElevated};
          color: ${theme.text};
        }
        #storybook-root {
          display: flex;
          align-items: center;
          justify-content: center;
        }
      `}</style>
      <div
        ref={setPortalContainer}
        className="sc-shell sb-unstyled"
        data-theme={theme.mode}
        style={{
          ...styleTokens,
          width: '100%',
          minHeight: '100vh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: padded ? 20 : 0,
          background: 'var(--sc-surface-elevated)',
          color: 'var(--sc-text)',
          boxSizing: 'border-box',
        }}
      >
        <ScPortalProvider value={portalContainer}>
          <ScTooltipProvider>{children}</ScTooltipProvider>
        </ScPortalProvider>
      </div>
    </>
  );
}
