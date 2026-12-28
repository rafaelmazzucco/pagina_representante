// Operator-owned CLI; no network and no credentials embedded. Run only against the private persistent directory.
import path from 'node:path';
import fs from 'node:fs';
import {openCatalog} from './store.mjs';
import {backupBeforeMigration} from './backup.mjs';
const [command,file]=process.argv.slice(2),storage=process.env.CATALOG_STORAGE;
if(!storage||!path.isAbsolute(storage))throw Error('Defina CATALOG_STORAGE absoluto para a base privada.');
const dbFile=path.join(storage,'catalog.sqlite');
if(!fs.existsSync(dbFile))throw Error('Catálogo inexistente; não será criada base vazia.');
await backupBeforeMigration(dbFile);const catalog=openCatalog(dbFile);
try{
 if(command==='queue'){
  if(!file)throw Error('Informe o caminho de saída do JSON.');
  fs.writeFileSync(file,JSON.stringify(catalog.queue(),null,2),{mode:0o600,flag:'wx'});
  console.log('Fila exportada.');
 }else if(command==='preview'||command==='import'){
  if(!file)throw Error('Informe um lote JSON.');
  const input=JSON.parse(fs.readFileSync(file,'utf8')),preview=catalog.previewResearch(input);
  if(command==='preview')console.log(JSON.stringify(preview,null,2));
  else {if(process.env.CONFIRM_RESEARCH_IMPORT!=='yes')throw Error('Confira a prévia e defina CONFIRM_RESEARCH_IMPORT=yes.');console.log(JSON.stringify(catalog.importResearch(input,preview.token)));}
 }else throw Error('Uso: npm run research -- queue|preview|import arquivo.json');
}finally{catalog.db.close()}
