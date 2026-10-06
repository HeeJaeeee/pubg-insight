import { Project, SyntaxKind, Node } from "ts-morph";
import * as fs from "fs";

const project = new Project({
  tsConfigFilePath: "apps/web/tsconfig.json",
});

project.addSourceFilesAtPaths("apps/web/src/**/*.{ts,tsx}");
const KOREAN_REGEX = /[가-힣]/;

for (const file of project.getSourceFiles()) {
  if (file.getFilePath().includes("names.ko.ts")) continue;
  if (file.getFilePath().includes("extract.ts")) continue;

  let needsIntl = false;

  function processNode(node: Node) {
    if (node.wasForgotten()) return;

    if (Node.isJsxText(node)) {
      const text = node.getLiteralText();
      if (KOREAN_REGEX.test(text) && !text.includes('\n')) {
        const trimmed = text.trim();
        if (trimmed) {
            // we will replace this manually later to avoid complexity now
        }
      }
    }
    node.forEachChild(processNode);
  }

  file.forEachChild(processNode);
}
