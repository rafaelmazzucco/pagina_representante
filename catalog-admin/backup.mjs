import {DatabaseSync,backup} from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import {randomUUID} from 'node:crypto';
// Consistent online backup, including committed WAL transactions. No live database replacement.
export async function backupBeforeMigration(filename,targetVersion=4){
 if(!fs.existsSync(filename))return null;
 const source=new DatabaseSync(filename,{readOnly:true});
 let dest=null;
 try{
  const version=source.prepare('PRAGMA user_version').get().user_version;
  if(version>=targetVersion)return null;
  const dir=path.join(path.dirname(filename),'backups');fs.mkdirSync(dir,{recursive:true,mode:0o700});
  dest=path.join(dir,`catalog-before-v${targetVersion}-${new Date().toISOString().replace(/[:.]/g,'-')}-${randomUUID()}.sqlite`);
  await backup(source,dest);fs.chmodSync(dest,0o600);
  const copy=new DatabaseSync(dest,{readOnly:true});try{const result=copy.prepare('PRAGMA quick_check').get();if(result.quick_check!=='ok')throw Error('Backup SQLite inconsistente.');}finally{copy.close()}
  return dest;
 }catch(e){if(dest&&fs.existsSync(dest))fs.unlinkSync(dest);throw e}finally{source.close()}
}
