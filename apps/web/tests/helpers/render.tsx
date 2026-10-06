import React, { type ReactElement, type ReactNode } from "react";
import { render as renderWithTestingLibrary, type RenderOptions } from "@testing-library/react";
import { NextIntlClientProvider } from "next-intl";
import messages from "@/messages/ko.json";

export * from "@testing-library/react";

export function render(ui: ReactElement, options?: RenderOptions) {
  const Wrapper = options?.wrapper;

  return renderWithTestingLibrary(ui, {
    ...options,
    wrapper: ({ children }: { children: ReactNode }) => (
      <NextIntlClientProvider locale="ko" messages={messages} timeZone="Asia/Seoul">
        {Wrapper ? <Wrapper>{children}</Wrapper> : children}
      </NextIntlClientProvider>
    ),
  });
}
