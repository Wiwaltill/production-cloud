<?php
declare(strict_types=1);

function ensure_scene_selection_schema(): void {
    static $ready=false;if($ready)return;
    $mysql=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql';
    $id=$mysql?'BIGINT UNSIGNED':'INTEGER';
    db()->exec("CREATE TABLE IF NOT EXISTS user_scene_selections (user_id $id NOT NULL, version_id $id NOT NULL, scene_id VARCHAR(768) NOT NULL, PRIMARY KEY (user_id,version_id), FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE, FOREIGN KEY (version_id) REFERENCES file_versions(id) ON DELETE CASCADE)".($mysql?' ENGINE=InnoDB DEFAULT CHARSET=utf8mb4':''));
    $ready=true;
}
function scene_selection_access(?array $user, mixed $version): int {
    if(!$user)fail(401,'Bitte zuerst anmelden.');
    if(!empty($user['must_change_password']))fail(403,'Bitte zuerst das Passwort ändern.');
    if(!is_string($version)||!preg_match('/^[1-9][0-9]{0,17}$/D',$version))fail(422,'Ungültige Dateiversion.');
    $v=one('SELECT v.original_name,d.production_id FROM file_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=?',[$version]);
    if(!$v)fail(404,'Dateiversion nicht gefunden.');
    production((int)$v['production_id'],$user);
    if(!in_array(strtolower(pathinfo($v['original_name'],PATHINFO_EXTENSION)),['dm7f','clf','snap','snip','scn','snp','shw'],true))fail(422,'Diese Datei enthält keine unterstützten Pultstände.');
    return (int)$version;
}
function scene_selection_read(array $user,int $version): ?string {
    ensure_scene_selection_schema();return one('SELECT scene_id FROM user_scene_selections WHERE user_id=? AND version_id=?',[$user['id'],$version])['scene_id']??null;
}
function scene_selection_save(array $user,int $version,mixed $scene): void {
    if(!is_string($scene)||strlen($scene)>768||!preg_match('/^(?:current|(?:dm7|ql|wing|m32):[^\x00-\x1f\x7f]+)$/uD',$scene))fail(422,'Ungültiger Speicherstand.');
    ensure_scene_selection_schema();
    $sql=db()->getAttribute(PDO::ATTR_DRIVER_NAME)==='mysql'?' ON DUPLICATE KEY UPDATE scene_id=VALUES(scene_id)':' ON CONFLICT(user_id,version_id) DO UPDATE SET scene_id=excluded.scene_id';
    query('INSERT INTO user_scene_selections (user_id,version_id,scene_id) VALUES (?,?,?)'.$sql,[$user['id'],$version,$scene]);
}
function scene_selection_route(?array $user): never {
    try {
        $method=$_SERVER['REQUEST_METHOD'];if(!in_array($method,['GET','POST'],true))fail(405,'Methode nicht unterstützt.');
        $version=scene_selection_access($user,$_GET['version']??null);
        if($method==='POST'){csrf_check();scene_selection_save($user,$version,$_POST['scene_id']??null);}
        json_response(['ok'=>true,'scene_id'=>scene_selection_read($user,$version)]);
    }catch(Throwable $error){
        $code=$error instanceof DomainException?$error->getCode():500;
        if($code===500)error_log('Scene selection: '.$error->getMessage());
        json_response(['ok'=>false,'message'=>$code===500?'Die Szenenauswahl konnte nicht gespeichert oder geladen werden.':$error->getMessage()],$code);
    }
}
