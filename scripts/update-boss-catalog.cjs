const fs = require('node:fs');
const path = require('node:path');
const {execFileSync} = require('node:child_process');
const root = path.resolve(__dirname, '..');
const target = path.join(root, 'data/bosses.json');
const db = JSON.parse(fs.readFileSync(target, 'utf8'));
async function page(game) {
  return execFileSync(process.platform === 'win32' ? 'curl.exe' : 'curl',
    ['--fail','--location','--silent','--show-error','--retry','2','--max-time','45','https://'+game+'.nanoka.cc/'],
    {encoding:'utf8',maxBuffer:30*1024*1024});
}
function parsePage(html, game) {
  for (const [,attrs,body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/g)) {
    const match=attrs.match(new RegExp('data-url="https://static\\.nanoka\\.cc/'+game+'/([^/]+)/monster\\.json"'));
    if (!match) continue;
    const envelope=JSON.parse(body);
    if(envelope.status!==200) throw Error('Source returned '+envelope.status);
    const raw=JSON.parse(envelope.body), seen=new Set();
    const rows=Object.entries(raw).filter(([,x])=>x.ko&&x.icon&&(game==='hsr'?/Boss|Elite/.test(x.rank):x.rarity>=3)).flatMap(([id,x])=>{
      const name=x.ko.replace(/<[^>]*>/g,'').trim();if(seen.has(name))return [];seen.add(name);
      const image='https://static.nanoka.cc/assets/'+game+'/'+(game==='hsr'?'monsterfigure/':'')+x.icon.split('/').pop().replace(/\.png$/,'.webp');
      return [{id,name,en:x.en||'',image,localImage:image,weaknesses:x.weak||[]}];
    });
    if(rows.length<10) throw Error('Incomplete boss list');
    return {version:match[1],rows};
  }
  throw Error('Current monster data not found in source page');
}
async function main(){let failures=0;for(const game of ['hsr','zzz'])try {
  const {version,rows}=parsePage(await page(game),game);const existing=db.bosses[game];let added=0;
  for(const row of rows)if(!existing.some(x=>x.id===row.id||x.name===row.name)){existing.push(row);added++;}
  (db.versions ||= {})[game]=version;(db.checkedAt ||= {})[game]=new Date().toISOString();
  console.log(game+': '+version+', '+rows.length+' source rows, '+added+' new');
}catch(e){failures++;console.error(game+': '+e.message+' (existing data preserved)');}
fs.writeFileSync(target,JSON.stringify(db,null,2)+'\n');if(failures)process.exitCode=1;}
if(require.main===module)main();
module.exports={parsePage};
