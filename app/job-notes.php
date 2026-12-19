<?php
declare(strict_types=1);

function ensure_job_notes_schema(): void {
    static $ready=false;if($ready)return;
    if(db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite') db()->exec("CREATE TABLE IF NOT EXISTS job_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, job_id INTEGER NOT NULL REFERENCES jobs(id) ON DELETE CASCADE, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, legacy_field TEXT NULL, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(job_id,legacy_field))");
    else db()->exec("CREATE TABLE IF NOT EXISTS job_notes (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, job_id BIGINT UNSIGNED NOT NULL, title VARCHAR(120) NOT NULL DEFAULT '', body MEDIUMTEXT NOT NULL, legacy_field VARCHAR(10) NULL, revision INT UNSIGNED NOT NULL DEFAULT 1, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE KEY (job_id,legacy_field), INDEX (job_id,id), FOREIGN KEY (job_id) REFERENCES jobs(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $ready=true;
}
function job_notes_lock(int $jobId): array {
    $suffix=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';
    $j=one('SELECT * FROM jobs WHERE id = ?'.$suffix,[$jobId]);if(!$j)fail(404,'Unterjob nicht gefunden.');return $j;
}
function migrate_job_notes(array $j): void {
    ensure_job_notes_schema();$key='job_notes_migrated_'.$j['id'];
    if(one('SELECT setting_key FROM settings WHERE setting_key = ?',[$key]))return;
    $own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        $current=job_notes_lock((int)$j['id']);
        if(!one('SELECT setting_key FROM settings WHERE setting_key = ?',[$key])){
            foreach(['notes'=>'Jobnotizen','rider'=>'Weitere technische Notizen'] as $field=>$title)if(trim($current[$field])!=='')query('INSERT INTO job_notes (job_id,title,body,legacy_field) VALUES (?, ?, ?, ?)',[$j['id'],$title,$current[$field],$field]);
            setting_write($key,'1');
        }
        if($own)db()->commit();
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
function job_notes(array $j): array {migrate_job_notes($j);return all('SELECT * FROM job_notes WHERE job_id = ? ORDER BY id',[$j['id']]);}
function save_job_note(array $j, int $id, string $title, string $body, int $revision=0): int {
    if(trim($body)===''||strlen($body)>200000||strlen($title)>120)throw new InvalidArgumentException('Bitte einen Notiztext eingeben (maximal 200.000 Bytes, Titel maximal 120 Bytes).');
    migrate_job_notes($j);$own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        job_notes_lock((int)$j['id']);
        if($id){
            $note=one('SELECT * FROM job_notes WHERE id = ? AND job_id = ?',[$id,$j['id']]);if(!$note)fail(404,'Notizzettel gehört nicht zu diesem Unterjob oder wurde gelöscht.');
            if((int)$note['revision']!==$revision)fail(409,'Dieser Notizzettel wurde zwischenzeitlich geändert. Bitte die Seite neu laden; dein Entwurf bleibt im Formular erhalten.');
            query('UPDATE job_notes SET title = ?, body = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND job_id = ?',[$title,$body,$id,$j['id']]);
            if(in_array($note['legacy_field'],['notes','rider'],true))query('UPDATE jobs SET '.$note['legacy_field'].' = ? WHERE id = ?',[$body,$j['id']]);
        }else{query('INSERT INTO job_notes (job_id,title,body) VALUES (?, ?, ?)',[$j['id'],$title,$body]);$id=(int)db()->lastInsertId();}
        if($own)db()->commit();return $id;
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
function delete_job_note(array $j,int $id,int $revision): void {
    migrate_job_notes($j);$own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        job_notes_lock((int)$j['id']);$note=one('SELECT * FROM job_notes WHERE id = ? AND job_id = ?',[$id,$j['id']]);if(!$note)fail(404,'Notizzettel gehört nicht zu diesem Unterjob oder wurde gelöscht.');
        if((int)$note['revision']!==$revision)fail(409,'Dieser Notizzettel wurde zwischenzeitlich geändert. Bitte vor dem Löschen die Seite neu laden.');
        query('DELETE FROM job_notes WHERE id = ? AND job_id = ?',[$id,$j['id']]);
        if(in_array($note['legacy_field'],['notes','rider'],true))query('UPDATE jobs SET '.$note['legacy_field']." = '' WHERE id = ?",[$j['id']]);
        if($own)db()->commit();
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
// Compatibility with edit forms opened before the update: migrate their text into a separate card.
function update_legacy_job_notes(array $j,array $input): void {
    migrate_job_notes($j);
    foreach(['notes'=>'Jobnotizen','rider'=>'Weitere technische Notizen'] as $field=>$title)if(array_key_exists($field,$input)){
        $body=text_input($field,200000);$note=one('SELECT * FROM job_notes WHERE job_id = ? AND legacy_field = ?',[$j['id'],$field]);
        if($body===''){if($note)delete_job_note($j,(int)$note['id'],(int)$note['revision']);continue;}
        if($note)save_job_note($j,(int)$note['id'],$note['title'],$body,(int)$note['revision']);
        else{ $id=save_job_note($j,0,$title,$body);query('UPDATE job_notes SET legacy_field = ? WHERE id = ?',[$field,$id]);query('UPDATE jobs SET '.$field.' = ? WHERE id = ?',[$body,$j['id']]); }
    }
}
