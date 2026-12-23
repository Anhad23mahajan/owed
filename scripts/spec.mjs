// Check the original networks, and optionally the three running local sites.
// Use AGENTIC_WEB_DIR to select an alternative official checkout.
import { access } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import { resolve,join } from 'node:path';
import { ROOT, SITES, settings } from '../proxy/stage.mjs';

const checkout=resolve(process.env.AGENTIC_WEB_DIR||join(ROOT,'../agentic-web'));
const scripts=join(checkout,'skills/agentify-website/scripts');
const names=['owed_desk','demo_bank_one','demo_bank_two'];
try {
  await access(join(scripts,'build_network.mjs'));
} catch {
  console.error('Clone cognizant-ai-labs/agentic-web beside this folder, or set AGENTIC_WEB_DIR to that checkout.');
  process.exit(1);
}
function run(script,...args){
 const result=spawnSync(process.execPath,[join(scripts,script+'.mjs'),...args],{stdio:'inherit',cwd:ROOT});
 if(result.status!==0) process.exit(result.status??1);
}
for(const [i,dir] of SITES.entries()){
 run('build_network',dir+'/'+names[i]+'.hocon','--manifest',dir+'/agent-manifest.json','--check');
}
if(process.argv.includes('--partners')){
 const { origins } = settings({local:true, ipv4:process.argv.includes('--ipv4')});
 for(const i of [0,1,2]){
   run('check_partner',origins[i]+'/'+names[i],'--origin',origins[i===0?1:0]);
 }
}
