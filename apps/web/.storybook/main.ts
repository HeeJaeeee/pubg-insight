import type { StorybookConfig } from "@storybook/nextjs-vite";

const config: StorybookConfig = {
  framework: "@storybook/nextjs-vite",
  stories: [
    "../stories/**/*.stories.@(ts|tsx)",
    "../src/stories/**/*.stories.@(ts|tsx)",
  ],
  staticDirs: ["../public"],
};

export default config;
