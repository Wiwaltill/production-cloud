<?php
declare(strict_types=1);

function ensure_production_notes_schema(): void {
    static $ready=false;if($ready)return;
    if(db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='sqlite') db()->exec("CREATE TABLE IF NOT EXISTS production_notes (id INTEGER PRIMARY KEY AUTOINCREMENT, production_id INTEGER NOT NULL REFERENCES productions(id) ON DELETE CASCADE, title TEXT NOT NULL DEFAULT '', body TEXT NOT NULL, legacy_field TEXT NULL, revision INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, UNIQUE(production_id,legacy_field))");
    else db()->exec("CREATE TABLE IF NOT EXISTS production_notes (id BIGINT UNSIGNED AUTO_INCREMENT PRIMARY KEY, production_id BIGINT UNSIGNED NOT NULL, title VARCHAR(120) NOT NULL DEFAULT '', body MEDIUMTEXT NOT NULL, legacy_field VARCHAR(10) NULL, revision INT UNSIGNED NOT NULL DEFAULT 1, created_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, UNIQUE KEY (production_id,legacy_field), INDEX (production_id,id), FOREIGN KEY (production_id) REFERENCES productions(id) ON DELETE CASCADE) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4");
    $ready=true;
}
function production_notes_lock(int $productionId): array {
    $suffix=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' FOR UPDATE':'';
    $p=one('SELECT * FROM productions WHERE id = ?'.$suffix,[$productionId]);if(!$p)fail(404,'Produktion nicht gefunden.');return $p;
}
function migrate_production_notes(array $p): void {
    ensure_production_notes_schema();$key='production_notes_migrated_'.$p['id'];
    if(one('SELECT setting_key FROM settings WHERE setting_key = ?',[$key]))return;
    $own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        $current=production_notes_lock((int)$p['id']);
        if(!one('SELECT setting_key FROM settings WHERE setting_key = ?',[$key])){
            foreach(['notes'=>'Produktionsnotizen','rider'=>'Weitere technische Notizen'] as $field=>$title)if(trim($current[$field])!=='')query('INSERT INTO production_notes (production_id,title,body,legacy_field) VALUES (?, ?, ?, ?)',[$p['id'],$title,$current[$field],$field]);
            setting_write($key,'1');
        }
        if($own)db()->commit();
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
function production_notes(array $p): array {migrate_production_notes($p);return ordered_production_notes($p);}
function save_production_note(array $p, int $id, string $title, string $body, int $revision=0, ?string $color=null): int {
    if($color!==null&&!array_key_exists($color,JOB_NOTE_COLORS))throw new InvalidArgumentException('Ungültige Notizzettelfarbe.');
    if(trim($body)===''||strlen($body)>200000||strlen($title)>120)throw new InvalidArgumentException('Bitte einen Notiztext eingeben (maximal 200.000 Bytes, Titel maximal 120 Bytes).');
    migrate_production_notes($p);$own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        production_notes_lock((int)$p['id']);
        if($id){
            $note=one('SELECT * FROM production_notes WHERE id = ? AND production_id = ?',[$id,$p['id']]);if(!$note)fail(404,'Notizzettel gehört nicht zu dieser Produktion oder wurde gelöscht.');
            if((int)$note['revision']!==$revision)fail(409,'Dieser Notizzettel wurde zwischenzeitlich geändert. Bitte die Seite neu laden; dein Entwurf bleibt im Formular erhalten.');
            query('UPDATE production_notes SET title = ?, body = ?, revision = revision + 1, updated_at = CURRENT_TIMESTAMP WHERE id = ? AND production_id = ?',[$title,$body,$id,$p['id']]);
            if(in_array($note['legacy_field'],['notes','rider'],true))query('UPDATE productions SET '.$note['legacy_field'].' = ? WHERE id = ?',[$body,$p['id']]);
        }else{query('INSERT INTO production_notes (production_id,title,body) VALUES (?, ?, ?)',[$p['id'],$title,$body]);$id=(int)db()->lastInsertId();}
        if($color!==null)set_production_note_color($p,$id,$color);
        if($own)db()->commit();return $id;
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
function delete_production_note(array $p,int $id,int $revision): void {
    migrate_production_notes($p);$own=!db()->inTransaction();if($own)db()->beginTransaction();
    try{
        production_notes_lock((int)$p['id']);$note=one('SELECT * FROM production_notes WHERE id = ? AND production_id = ?',[$id,$p['id']]);if(!$note)fail(404,'Notizzettel gehört nicht zu dieser Produktion oder wurde gelöscht.');
        if((int)$note['revision']!==$revision)fail(409,'Dieser Notizzettel wurde zwischenzeitlich geändert. Bitte vor dem Löschen die Seite neu laden.');
        query('DELETE FROM production_notes WHERE id = ? AND production_id = ?',[$id,$p['id']]);
        $colors=production_note_colors($p);unset($colors[$id]);setting_write('production_note_colors_'.$p['id'],json_encode($colors,JSON_THROW_ON_ERROR));
        if(in_array($note['legacy_field'],['notes','rider'],true))query('UPDATE productions SET '.$note['legacy_field']." = '' WHERE id = ?",[$p['id']]);
        if($own)db()->commit();
    }catch(Throwable $error){if($own&&db()->inTransaction())db()->rollBack();throw $error;}
}
// Compatibility with edit forms opened before the update: migrate their text into a separate card.
function update_legacy_production_notes(array $p,array $input): void {
    migrate_production_notes($p);
    foreach(['notes'=>'Produktionsnotizen','rider'=>'Weitere technische Notizen'] as $field=>$title)if(array_key_exists($field,$input)){
        $body=text_input($field,200000);$note=one('SELECT * FROM production_notes WHERE production_id = ? AND legacy_field = ?',[$p['id'],$field]);
        if($body===''){if($note)delete_production_note($p,(int)$note['id'],(int)$note['revision']);continue;}
        if($note)save_production_note($p,(int)$note['id'],$note['title'],$body,(int)$note['revision']);
        else{ $id=save_production_note($p,0,$title,$body);query('UPDATE production_notes SET legacy_field = ? WHERE id = ?',[$field,$id]);query('UPDATE productions SET '.$field.' = ? WHERE id = ?',[$body,$p['id']]); }
    }
}

function ordered_production_notes(array $p): array {
    $notes=all('SELECT * FROM production_notes WHERE production_id = ? ORDER BY id',[$p['id']]);
    $saved=json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['production_note_order_'.$p['id']])['setting_value']??'[]',true);
    if(!is_array($saved)||!array_is_list($saved))return $notes;
    $byId=[];foreach($notes as $note)$byId[(int)$note['id']]=$note;
    $ordered=[];foreach($saved as $id)if(is_int($id)&&isset($byId[$id])){$ordered[]=$byId[$id];unset($byId[$id]);}
    return array_merge($ordered,array_values($byId));
}
function reorder_production_notes(array $p,mixed $order,mixed $previous): array {
    $parse=static function(mixed $values): array {
        if(!is_array($values)||!array_is_list($values))throw new InvalidArgumentException('Ungültige Notizzettel-Reihenfolge.');
        $ids=[];foreach($values as $value){if((!is_string($value)&&!is_int($value))||!preg_match('/^[1-9][0-9]{0,18}$/D',(string)$value))throw new InvalidArgumentException('Ungültiger Notizzettel.');$ids[]=(int)$value;}
        if(count(array_unique($ids))!==count($ids))throw new InvalidArgumentException('Ein Notizzettel ist mehrfach enthalten.');return $ids;
    };
    $order=$parse($order);$previous=$parse($previous);migrate_production_notes($p);db()->beginTransaction();
    try{
        production_notes_lock((int)$p['id']);$current=array_map('intval',array_column(ordered_production_notes($p),'id'));
        $expected=$current;$actual=$order;sort($expected);sort($actual);
        if($previous!==$current||$actual!==$expected)fail(409,'Die Notizzettel wurden zwischenzeitlich verändert. Bitte die Seite neu laden, bevor du erneut sortierst.');
        setting_write('production_note_order_'.$p['id'],json_encode($order,JSON_THROW_ON_ERROR));db()->commit();return $order;
    }catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
}

function production_note_colors(array $p): array {
    $colors=json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['production_note_colors_'.$p['id']])['setting_value']??'{}',true);
    return is_array($colors)?$colors:[];
}
function production_note_color(array $p,int $id): string {
    $color=production_note_colors($p)[$id]??'yellow';return is_string($color)&&isset(JOB_NOTE_COLORS[$color])?$color:'yellow';
}
function set_production_note_color(array $p,int $id,string $color): void {
    $colors=production_note_colors($p);$colors[$id]=$color;setting_write('production_note_colors_'.$p['id'],json_encode($colors,JSON_THROW_ON_ERROR));
}

function change_production_note_color(array $p,int $id,string $color): void {
    if(!isset(JOB_NOTE_COLORS[$color]))throw new InvalidArgumentException('Ungültige Notizzettelfarbe.');
    migrate_production_notes($p);db()->beginTransaction();
    try{
        production_notes_lock((int)$p['id']);
        if(!one('SELECT id FROM production_notes WHERE id = ? AND production_id = ?',[$id,$p['id']]))fail(404,'Notizzettel gehört nicht zu dieser Produktion oder wurde gelöscht.');
        set_production_note_color($p,$id,$color);db()->commit();
    }catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
}
