const { Project, SyntaxKind } = require('ts-morph');
const fs = require('fs');

const ko = JSON.parse(fs.readFileSync('E:/Dev/PUBG Insight-v2/apps/web/src/messages/ko.json', 'utf8'));
const staticKeys = Object.keys(ko).filter(k => !k.includes('{'));
const staticKeySet = new Set(staticKeys);

const project = new Project();
project.addSourceFilesAtPaths('E:/Dev/PUBG Insight-v2/apps/web/src/**/*.tsx');

let updatedFiles = 0;

for (const sf of project.getSourceFiles()) {
    if (sf.getFilePath().includes('api') || sf.getFilePath().includes('messages')) continue;

    let fileNeedsImport = false;

    // Find all functions (components)
    const functions = [
        ...sf.getDescendantsOfKind(SyntaxKind.FunctionDeclaration),
        ...sf.getDescendantsOfKind(SyntaxKind.ArrowFunction),
        ...sf.getDescendantsOfKind(SyntaxKind.FunctionExpression)
    ];

    let fileChanged = false;

    for (const func of functions) {
        let componentNeedsT = false;
        
        // Traverse strings in this function
        func.forEachDescendant(node => {
            if (node.getKind() === SyntaxKind.JsxText) {
                const text = node.getText().trim();
                // Special case: some JsxText might be multiline or have spaces. 
                // We'll replace exact match.
                if (staticKeySet.has(text)) {
                    node.replaceWithText(`{t('${text}')}`);
                    componentNeedsT = true;
                    fileChanged = true;
                }
            } else if (node.getKind() === SyntaxKind.StringLiteral) {
                const text = node.getLiteralValue().trim();
                const parentKind = node.getParent().getKind();
                
                // Do not replace imports, JSX attributes (unless they are aria-labels etc, but for now we skip standard attrs or wrap them), 
                // Wait, if it's a JSX attribute like placeholder="닉네임", we should replace it with placeholder={t('닉네임')}
                if (staticKeySet.has(text) && parentKind !== SyntaxKind.ImportDeclaration && parentKind !== SyntaxKind.PropertyAssignment) {
                    if (parentKind === SyntaxKind.JsxAttribute) {
                        node.replaceWithText(`{t('${text}')}`);
                    } else {
                        node.replaceWithText(`t('${text}')`);
                    }
                    componentNeedsT = true;
                    fileChanged = true;
                }
            }
        });

        if (componentNeedsT) {
            fileNeedsImport = true;
            // Inject const t = useTranslations();
            const body = func.getBody();
            if (body && body.getKind() === SyntaxKind.Block) {
                // Check if already has t
                const hasT = body.getStatements().some(s => s.getText().includes('useTranslations('));
                if (!hasT) {
                    body.insertStatements(0, 'const t = useTranslations();');
                }
            }
        }
    }

    if (fileNeedsImport) {
        const hasImport = sf.getImportDeclarations().some(imp => imp.getModuleSpecifierValue() === 'next-intl');
        if (!hasImport) {
            sf.insertImportDeclaration(0, {
                namedImports: ['useTranslations'],
                moduleSpecifier: 'next-intl'
            });
        }
        sf.saveSync();
        updatedFiles++;
        console.log('Updated', sf.getFilePath());
    }
}

console.log('Total translated files:', updatedFiles);
