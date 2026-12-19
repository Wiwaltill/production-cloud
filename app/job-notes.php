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
function job_notes(array $j): array {migrate_job_notes($j);return ordered_job_notes($j);}
function save_job_note(array $j, int $id, string $title, string $body, int $revision=0, ?string $color=null): int {
    if($color!==null&&!array_key_exists($color,JOB_NOTE_COLORS))throw new InvalidArgumentException('Ungültige Notizzettelfarbe.');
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
        if($color!==null)set_job_note_color($j,$id,$color);
        if($own)db()->commit();return $id;
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
function delete_job_note(array $j,int $id,int $revision): void {
    migrate_job_notes($j);$own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        job_notes_lock((int)$j['id']);$note=one('SELECT * FROM job_notes WHERE id = ? AND job_id = ?',[$id,$j['id']]);if(!$note)fail(404,'Notizzettel gehört nicht zu diesem Unterjob oder wurde gelöscht.');
        if((int)$note['revision']!==$revision)fail(409,'Dieser Notizzettel wurde zwischenzeitlich geändert. Bitte vor dem Löschen die Seite neu laden.');
        query('DELETE FROM job_notes WHERE id = ? AND job_id = ?',[$id,$j['id']]);
        $colors=job_note_colors($j);unset($colors[$id]);setting_write('job_note_colors_'.$j['id'],json_encode($colors,JSON_THROW_ON_ERROR));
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

function ordered_job_notes(array $j): array {
    $notes=all('SELECT * FROM job_notes WHERE job_id = ? ORDER BY id',[$j['id']]);
    $saved=json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['job_note_order_'.$j['id']])['setting_value']??'[]',true);
    if(!is_array($saved)||!array_is_list($saved))return $notes;
    $byId=[];foreach($notes as $note)$byId[(int)$note['id']]=$note;
    $ordered=[];foreach($saved as $id)if(is_int($id)&&isset($byId[$id])){$ordered[]=$byId[$id];unset($byId[$id]);}
    return array_merge($ordered,array_values($byId));
}
function reorder_job_notes(array $j,mixed $order,mixed $previous): array {
    $parse=static function(mixed $values): array {
        if(!is_array($values)||!array_is_list($values))throw new InvalidArgumentException('Ungültige Notizzettel-Reihenfolge.');
        $ids=[];foreach($values as $value){if((!is_string($value)&&!is_int($value))||!preg_match('/^[1-9][0-9]{0,18}$/D',(string)$value))throw new InvalidArgumentException('Ungültiger Notizzettel.');$ids[]=(int)$value;}
        if(count(array_unique($ids))!==count($ids))throw new InvalidArgumentException('Ein Notizzettel ist mehrfach enthalten.');return $ids;
    };
    $order=$parse($order);$previous=$parse($previous);migrate_job_notes($j);db()->beginTransaction();
    try{
        job_notes_lock((int)$j['id']);$current=array_map('intval',array_column(ordered_job_notes($j),'id'));
        $expected=$current;$actual=$order;sort($expected);sort($actual);
        if($previous!==$current||$actual!==$expected)fail(409,'Die Notizzettel wurden zwischenzeitlich verändert. Bitte die Seite neu laden, bevor du erneut sortierst.');
        setting_write('job_note_order_'.$j['id'],json_encode($order,JSON_THROW_ON_ERROR));db()->commit();return $order;
    }catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
}

const JOB_NOTE_COLORS = ['yellow'=>'Gelb','blue'=>'Blau','green'=>'Grün','red'=>'Rot','purple'=>'Lila','gray'=>'Grau'];
function job_note_colors(array $j): array {
    $colors=json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['job_note_colors_'.$j['id']])['setting_value']??'{}',true);
    return is_array($colors)?$colors:[];
}
function job_note_color(array $j,int $id): string {
    $color=job_note_colors($j)[$id]??'yellow';return is_string($color)&&isset(JOB_NOTE_COLORS[$color])?$color:'yellow';
}
function set_job_note_color(array $j,int $id,string $color): void {
    $colors=job_note_colors($j);$colors[$id]=$color;setting_write('job_note_colors_'.$j['id'],json_encode($colors,JSON_THROW_ON_ERROR));
}

function change_job_note_color(array $j,int $id,string $color): void {
    if(!isset(JOB_NOTE_COLORS[$color]))throw new InvalidArgumentException('Ungültige Notizzettelfarbe.');
    migrate_job_notes($j);db()->beginTransaction();
    try{
        job_notes_lock((int)$j['id']);
        if(!one('SELECT id FROM job_notes WHERE id = ? AND job_id = ?',[$id,$j['id']]))fail(404,'Notizzettel gehört nicht zu diesem Unterjob oder wurde gelöscht.');
        set_job_note_color($j,$id,$color);db()->commit();
    }catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
}

// A rendering scope carries the parent identity; it is never accepted from request data.
function production_note_scope(array $p): array { $p['_production_notes']=true;$p['production_id']=$p['id'];return $p; }
function note_scope_call(array $scope,string $operation,mixed ...$args): mixed {
    $prefix=!empty($scope['_production_notes'])?'production':'job';
    if($operation==='note_find'){foreach(note_scope_call($scope,'notes') as $note)if((int)$note['id']===$args[0])return $note;fail(404,'Notizzettel nicht gefunden.');}
    $function=match($operation){'note_save'=>'save_'.$prefix.'_note','note_delete'=>'delete_'.$prefix.'_note','note_color_change'=>'change_'.$prefix.'_note_color','notes_reorder'=>'reorder_'.$prefix.'_notes',default=>$prefix.'_'.$operation};
    return $function($scope,...$args);
}

// Retrying a creation after a lost response must return the original note, not insert again.
function create_scoped_note(array $scope,string $key,string $title,string $body,?string $color): int {
    if(!preg_match('/^[a-f0-9]{32}$/D',$key))throw new InvalidArgumentException('Ungültiger Notiz-Entwurf.');
    $prefix=!empty($scope['_production_notes'])?'production':'job';$migrate='migrate_'.$prefix.'_notes';$lock=$prefix.'_notes_lock';
    $migrate($scope);db()->beginTransaction();
    try{
        $lock((int)$scope['id']);$setting=$prefix.'_note_creations_'.$scope['id'];
        $keys=json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?',[$setting])['setting_value']??'{}',true);if(!is_array($keys))$keys=[];
        if(isset($keys[$key])){$id=(int)$keys[$key];note_scope_call($scope,'note_find',$id);}
        else{$id=note_scope_call($scope,'note_save',0,$title,$body,0,$color);$keys[$key]=$id;setting_write($setting,json_encode($keys,JSON_THROW_ON_ERROR));}
        db()->commit();return $id;
    }catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
}
