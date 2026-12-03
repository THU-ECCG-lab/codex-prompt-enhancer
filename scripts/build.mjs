import {build} from 'esbuild';
import {readFile,writeFile,mkdir,copyFile} from 'node:fs/promises';
import {resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {inventory,listFiles,containedPath} from './package-files.mjs';
import {VERSION} from '../src/version.mjs';

const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const pkg=JSON.parse(await readFile(resolve(root,'package.json'),'utf8'));
const manifest=JSON.parse(await readFile(resolve(root,'plugin.json'),'utf8'));
if(!/^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.test(pkg.version)||manifest.version!==pkg.version||VERSION!==pkg.version)throw new Error('package.json, plugin.json and src/version.mjs must have the same release version');
if(manifest.name!=='research-prompt-preview')throw new Error('Keep the internal plugin ID stable');
for(const file of ['README.md','README.zh-CN.md','LICENSE'])await readFile(resolve(root,file));
await import('./third-party-notices.mjs');
await mkdir(resolve(root,'dist'),{recursive:true});
const ui=await build({entryPoints:[resolve(root,'src/ui/app.js')],bundle:true,write:false,format:'esm',target:'es2022',minify:false,legalComments:'inline'});
const css=await readFile(resolve(root,'src/ui/style.css'),'utf8');
let html=await readFile(resolve(root,'src/ui/index.html'),'utf8');
html=html.replace(/<link[^>]*href=["'](?:\.\/)?style\.css["'][^>]*>/,'');
html=html.replace(/<script[^>]*src=["'](?:\.\/)?app\.js["'][^>]*>\s*<\/script>/,'');
html=html.replace('</head>',()=>'<style>'+css+'</style></head>').replace('</body>',()=>'<script type="module">'+ui.outputFiles[0].text.replace(/<\/script/gi,'<\\/script')+'</script></body>');
await writeFile(resolve(root,'dist/panel.html'),html);
await build({entryPoints:[resolve(root,'src/server.mjs')],bundle:true,outfile:resolve(root,'dist/server.mjs'),platform:'node',format:'esm',target:'node22',legalComments:'inline',banner:{js:'import { createRequire as __createRequire } from "node:module"; const require = __createRequire(import.meta.url);'}});
const runtime=resolve(root,'plugin');
await mkdir(runtime,{recursive:true});
const files=['plugin.json','mcp.json','LICENSE','THIRD_PARTY_NOTICES.md','dist/server.mjs','dist/panel.html'];
for(const directory of ['skills','third-party-licenses'])for(const file of await listFiles(resolve(root,directory)))files.push(directory+'/'+file);
files.sort();
const expected=new Set([...files,'PACKAGE_MANIFEST.json']);
for(const file of await listFiles(runtime))if(!expected.has(file))throw new Error('Unexpected generated plugin file; inspect and remove it before rebuilding: '+file);
for(const file of files) {
  const target=containedPath(runtime,file);
  await mkdir(dirname(target),{recursive:true});
  await copyFile(containedPath(root,file),target);
}
const entries=await inventory(runtime,{exclude:['PACKAGE_MANIFEST.json']});
await writeFile(resolve(runtime,'PACKAGE_MANIFEST.json'),JSON.stringify({format:1,name:manifest.name,version:pkg.version,files:entries},null,2)+'\n');
await import('./check-package.mjs');
console.log('Built dist/ for tests and self-contained plugin/ runtime v'+pkg.version);
