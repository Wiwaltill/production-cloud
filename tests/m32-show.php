<?php
declare(strict_types=1);
function run_m32_show_checks(array $admin,array $outsider,string $key): void {
    $documents=[];
    $add=function(string $name,int $production=1,int $job=1)use(&$documents,$key): array {
        query('INSERT INTO documents (production_id,job_id,title,category) VALUES (?,?,?,?)',[$production,$job,'Console fixture','console']);$doc=(int)db()->lastInsertId();$documents[]=$doc;
        query('INSERT INTO file_versions (document_id,version,original_name,storage_key,mime,size,sha256,note,uploaded_by) VALUES (?,1,?,?,?,8,?,?,1)',[$doc,$name,$key,'application/octet-stream',hash('sha256','fixture'),'']);return [$doc,(int)db()->lastInsertId()];
    };
    try{
        [$showDoc,$show]=$add('Tour_%.shw');[$sceneDoc,$scene]=$add('Tour_%.007.scn');[$snippetDoc,$snippet]=$add('Tour_%.003.snp');
        $add('Tour_%.007.scn',1,2);$add('TourXY.007.scn');$add('Other.007.scn');
        $files=m32_show_companions($admin,(string)$show);verify(count($files)===2,'Show companions match exact basename and production/job scope');
        $names=array_column($files,'name');sort($names);verify($names===['Tour_%.003.snp','Tour_%.007.scn'],'Show companions include scene and snippet filenames');
        denied(fn()=>m32_show_companions($outsider,(string)$show),403,'Show companion list enforces production access');
        query('INSERT INTO file_versions (document_id,version,original_name,storage_key,mime,size,sha256,note,uploaded_by) VALUES (?,2,?,?,?,8,?,?,1)',[$sceneDoc,'Tour_%.007.scn',$key,'application/octet-stream',hash('sha256','fixture'),'']);$new=(int)db()->lastInsertId();
        $files=m32_show_companions($admin,(string)$show);verify(count($files)===2&&in_array(url(['page'=>'download','version'=>$new]),array_column($files,'href'),true),'Only the latest version of a companion document is used');
        scene_selection_save($admin,$show,'m32:scene:007');verify(scene_selection_read($admin,$show)==='m32:scene:007','M32 scene selection uses the existing account preference store');
        query('DELETE FROM file_versions WHERE document_id=?',[$showDoc]);query('DELETE FROM documents WHERE id=?',[$showDoc]);verify(one('SELECT scene_id FROM user_scene_selections WHERE version_id=?',[$show])===null,'Deleting the show removes account scene selections');
    }finally{foreach($documents as $doc){query('DELETE FROM file_versions WHERE document_id=?',[$doc]);query('DELETE FROM documents WHERE id=?',[$doc]);}}
}
