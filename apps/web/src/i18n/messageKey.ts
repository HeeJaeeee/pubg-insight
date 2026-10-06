/** Source-text keys may contain periods; next-intl reserves ASCII periods for namespaces. */
export function messageKey(text: string): string {
  return text.replaceAll(".", "\uFF0E");
}
