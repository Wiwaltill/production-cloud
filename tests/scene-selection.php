<?php
declare(strict_types=1);
function run_scene_selection_checks(array $admin,array $member,array $freelancer,array $outsider): void {
    query('UPDATE file_versions SET original_name=? WHERE id=1',['example.dm7f']);
    $version=scene_selection_access($admin,'1');
    verify(scene_selection_read($admin,$version)===null,'Scene preference starts empty');
    scene_selection_save($admin,$version,'dm7:Scn/UserA/example.dm7s');
    verify(scene_selection_read($admin,$version)==='dm7:Scn/UserA/example.dm7s','Scene selection persists in account database');
    scene_selection_save($admin,$version,'current');
    verify(scene_selection_read($admin,$version)==='current','Scene selection upsert replaces old selection');
    verify(scene_selection_read($member,$version)===null,'Other account has independent scene selection');
    denied(fn()=>scene_selection_access(null,'1'),401,'Scene preference requires authentication');
    denied(fn()=>scene_selection_access($outsider,'1'),403,'Scene preference enforces file access');
    denied(fn()=>scene_selection_access($admin,'2'),422,'Scene preference rejects non-console files');
    denied(fn()=>scene_selection_access($admin,['1']),422,'Scene preference validates version type');
    denied(fn()=>scene_selection_save($admin,1,"ql:scene:1\n"),422,'Scene identity rejects control characters');
    query('INSERT INTO production_access (production_id,user_id) VALUES (1,3)');
    verify(scene_selection_access($freelancer,'1')===1,'Granted readers may store their own viewing preference');
    scene_selection_save($freelancer,1,'current');
    query('DELETE FROM production_access WHERE production_id=1 AND user_id=3');
    denied(fn()=>scene_selection_access($freelancer,'1'),403,'Revoked reader cannot read scene preference');
    query('DELETE FROM user_scene_selections');
    query('UPDATE file_versions SET original_name=? WHERE id=1',['dach.vwx']);
}
