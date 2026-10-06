import type { Decorator, Preview } from "@storybook/nextjs-vite";

import { UIProvider } from "../src/ui/providers";
import { MotionProvider, type ReducedMotionMode } from "../src/motion";
import { DEFAULT_THEME, isTheme, type Theme } from "../src/ui/theme";
import "../src/ui/global.css";

/**
 * Deterministic story theme: Dark/Light is selected via the Storybook toolbar
 * (global `theme`), never via OS randomness. Motion defaults to the
 * deterministic reduced final state (pixel goldens depend on it); a
 * `motion=enabled` global opts a story into real motion for motion review.
 * No timers, network, auth, randomness, or live PUBG calls in stories.
 */
const withDeterministicTheme: Decorator = (Story, context) => {
  const requested = (
    context.globals.theme ?? context.parameters.theme ?? DEFAULT_THEME
  ) as Theme;
  const theme = isTheme(requested) ? requested : DEFAULT_THEME;
  const motionMode: ReducedMotionMode =
    context.globals.motion === "enabled" ? "never" : "always";
  return (
    <div
      data-theme={theme}
      style={{
        minHeight: "100vh",
        background: "var(--color-canvas)",
        padding: "var(--space-page)",
      }}
    >
      <UIProvider mode={theme === "light" ? "light" : "dark"}>
        <MotionProvider reducedMotion={motionMode}>
          <Story />
        </MotionProvider>
      </UIProvider>
    </div>
  );
};

const preview: Preview = {
  globalTypes: {
    theme: {
      description: "Deterministic Dark/Light foundation theme",
      toolbar: {
        title: "Theme",
        icon: "mirror",
        items: [
          { value: "dark", title: "Dark (PUBG lobby field)", icon: "moon" },
          { value: "light", title: "Light (paper field)" },
        ],
        dynamicTitle: true,
      },
    },
    motion: {
      description:
        "Motion review: default is the deterministic reduced final state; enable to review real motion",
      toolbar: {
        title: "Motion",
        icon: "video",
        items: [
          { value: "reduced", title: "Reduced (golden default)", icon: "stop" },
          { value: "enabled", title: "Enabled (motion review)" },
        ],
        dynamicTitle: true,
      },
    },
  },
  initialGlobals: {
    theme: DEFAULT_THEME,
    motion: "reduced",
  },
  parameters: {
    layout: "fullscreen",
  },
  decorators: [withDeterministicTheme],
};

export default preview;
