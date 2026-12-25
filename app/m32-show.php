<?php
declare(strict_types=1);

function m32_show_companions(array $user,mixed $version): array {
    $id=scene_selection_access($user,$version);
    $source=one('SELECT v.original_name,d.job_id,d.production_id FROM file_versions v JOIN documents d ON d.id=v.document_id WHERE v.id=?',[$id]);
    if(strtolower(pathinfo($source['original_name'],PATHINFO_EXTENSION))!=='shw')fail(422,'Keine Showliste.');
    $base=pathinfo($source['original_name'],PATHINFO_FILENAME);
    $pattern=str_replace(['=','%','_'],['==','=%','=_'],$base).'.%';
    $scope=$source['job_id']===null?'d.job_id IS NULL':'d.job_id=?';
    $params=[$source['production_id']];if($source['job_id']!==null)$params[]=$source['job_id'];$params[]=$pattern;
    $versions=all("SELECT v.id,v.original_name FROM documents d JOIN file_versions v ON v.document_id=d.id WHERE d.production_id=? AND $scope AND v.version=(SELECT MAX(n.version) FROM file_versions n WHERE n.document_id=d.id) AND v.original_name LIKE ? ESCAPE '=' LIMIT 513",$params);
    if(count($versions)>512)fail(422,'Zu viele mögliche Begleitdateien.');
    $files=[];foreach($versions as $v)if(preg_match('/^'.preg_quote($base,'/').'\.[0-9]{3}\.(?:scn|snp)$/iD',$v['original_name']))$files[]=['name'=>$v['original_name'],'href'=>url(['page'=>'download','version'=>$v['id']])];
    return $files;
}
function m32_show_companions_route(?array $user): never {
    try{
        if(!$user)fail(401,'Bitte zuerst anmelden.');
        if($_SERVER['REQUEST_METHOD']!=='GET')fail(405,'Methode nicht unterstützt.');
        json_response(['ok'=>true,'files'=>m32_show_companions($user,$_GET['version']??null)]);
    }catch(Throwable $error){
        $code=$error instanceof DomainException?$error->getCode():500;
        if($code===500)error_log('M32 companions: '.$error->getMessage());
        json_response(['ok'=>false,'message'=>$code===500?'Begleitdateien konnten nicht geladen werden.':$error->getMessage()],$code);
    }
}
