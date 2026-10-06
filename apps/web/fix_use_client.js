const { Project, SyntaxKind } = require('ts-morph');
const project = new Project();
project.addSourceFilesAtPaths('E:/Dev/PUBG Insight-v2/apps/web/src/**/*.tsx');

let updated = 0;
for (const sf of project.getSourceFiles()) {
    const stmts = sf.getStatements();
    let useClientStmt = null;
    let index = 0;
    for (const s of stmts) {
        if (s.getKind() === SyntaxKind.ExpressionStatement && (s.getText() === '"use client";' || s.getText() === "'use client';")) {
            useClientStmt = s;
            break;
        }
        index++;
    }

    if (useClientStmt && index !== 0) {
        sf.insertStatements(0, '"use client";');
        useClientStmt.remove();
        sf.saveSync();
        updated++;
    }
}
console.log('Fixed', updated, 'files');
