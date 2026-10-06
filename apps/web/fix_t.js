const fs = require('fs');
let file = fs.readFileSync('E:/Dev/PUBG Insight-v2/apps/web/src/v2/scenes/combat/ReplayView.tsx', 'utf8');

file = file.replace('const t = useTranslations();', 'const tr = useTranslations();');
file = file.replace(/\bt\('/g, "tr('");
fs.writeFileSync('E:/Dev/PUBG Insight-v2/apps/web/src/v2/scenes/combat/ReplayView.tsx', file);
