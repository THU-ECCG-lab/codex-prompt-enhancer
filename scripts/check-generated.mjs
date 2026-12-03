import {spawnSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const result=spawnSync('git',['status','--porcelain=v1','--untracked-files=all','--','plugin','THIRD_PARTY_NOTICES.md','third-party-licenses'],{cwd:root,encoding:'utf8',windowsHide:true,shell:false});
if(result.error||result.status!==0)throw new Error('Could not check generated files with Git');
if(result.stdout.trim()) {
  console.error('Generated runtime/legal files differ from the commit, including untracked files. Run npm run build and review all generated changes.');
  console.error(result.stdout.trim());
  process.exitCode=1;
} else console.log('Generated runtime and legal files match the committed tree.');
