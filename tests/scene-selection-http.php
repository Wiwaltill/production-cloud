<?php
declare(strict_types=1);
function run_scene_selection_http_checks(callable $request,callable $token,array &$cookies): void {
    query('UPDATE file_versions SET original_name=? WHERE id=1',['example.scn']);
    $path='/index.php?page=scene-selection&version=1';
    $csrf=$token($request('/index.php')['body']);
    $r=$request($path);verify($r['status']===200&&json_decode($r['body'],true)['scene_id']===null,'HTTP account scene GET starts empty');
    $r=$request($path,['csrf'=>'invalid','scene_id'=>'current'],null,true);verify($r['status']===403,'HTTP scene save requires CSRF');
    $r=$request($path,['csrf'=>$csrf,'scene_id'=>'m32:single','user_id'=>2],null,true);verify($r['status']===200,'HTTP own scene selection saves');
    verify(scene_selection_read(one('SELECT * FROM users WHERE id=2'),1)===null,'HTTP ignores spoofed user identity');
    $first=$cookies;$cookies=[];
    $r=$request($path);verify($r['status']===401,'HTTP anonymous scene selection denied');
    $csrf=$token($request('/index.php?local=1')['body']);
    $request('/index.php',['action'=>'login','csrf'=>$csrf,'email'=>'user0@example.invalid','password'=>'test-password-only']);
    $r=$request($path);verify($r['status']===200&&json_decode($r['body'],true)['scene_id']==='m32:single','Independent login reads same account scene');
    $cookies=$first;
    query('UPDATE file_versions SET original_name=? WHERE id=1',['Fixture.shw']);query('UPDATE file_versions SET original_name=? WHERE id=2',['Fixture.007.scn']);
    $r=$request('/index.php?page=m32-companions&version=1');$data=json_decode($r['body'],true);
    verify($r['status']===200&&count($data['files'])===1&&$data['files'][0]['name']==='Fixture.007.scn','HTTP resolves authorized show companions');
    $r=$request('/index.php?page=m32-companions&version=1',['csrf'=>$csrf],null,true);verify($r['status']===405,'HTTP companion listing is read-only');
    query('UPDATE file_versions SET original_name=? WHERE id=2',['dach.vwx']);
    query('DELETE FROM user_scene_selections');query('UPDATE file_versions SET original_name=? WHERE id=1',['dach.vwx']);
}
