const { Project } = require('ts-morph');
const path = require('path');

const project = new Project();
const srcDir = path.resolve(__dirname, 'src');

project.addSourceFilesAtPaths("src/**/*.tsx");
project.addSourceFilesAtPaths("src/**/*.ts");

const sourceFiles = project.getSourceFiles();

let updated = 0;

for (const sourceFile of sourceFiles) {
    const imports = sourceFile.getImportDeclarations();
    let fileChanged = false;

    for (const importDecl of imports) {
        const moduleSpecifier = importDecl.getModuleSpecifierValue();

        if (moduleSpecifier.startsWith('.')) {
            // It's a relative import
            const absoluteImportPath = path.resolve(path.dirname(sourceFile.getFilePath()), moduleSpecifier);
            
            // Check if it's inside srcDir
            if (absoluteImportPath.startsWith(srcDir)) {
                // Determine the new specifier starting with @/
                const relativeToSrc = path.relative(srcDir, absoluteImportPath);
                // On windows, replace \ with /
                const newSpecifier = '@/' + relativeToSrc.replace(/\\/g, '/');
                
                if (moduleSpecifier !== newSpecifier) {
                    importDecl.setModuleSpecifier(newSpecifier);
                    fileChanged = true;
                }
            }
        }
    }

    if (fileChanged) {
        sourceFile.saveSync();
        updated++;
        console.log(`Updated ${sourceFile.getFilePath()}`);
    }
}

console.log(`Updated ${updated} files.`);
