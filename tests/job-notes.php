<?php
function run_job_note_checks(array $admin): void {
    query('INSERT INTO productions (title,notes,rider,created_by) VALUES (?, ?, ?, ?)', ['Notes test','','',$admin['id']]);$pid=(int)db()->lastInsertId();$p=production($pid,$admin);
    foreach(['Legacy text',''] as $notes)query('INSERT INTO jobs (production_id,title,discipline,notes,rider) VALUES (?, ?, ?, ?, ?)',[$pid,'Note job','general',$notes,$notes!==''?'Technical legacy':'']);
    $jobs=all('SELECT * FROM jobs WHERE production_id = ? ORDER BY id',[$pid]);[$j,$other]=$jobs;
    $legacy=job_notes($j);verify(count($legacy)===2 && $legacy[0]['body']==='Legacy text' && $legacy[1]['body']==='Technical legacy','Existing text fields migrate into separate notes without losing content');
    verify(array_column(job_notes($j),'id')===array_column($legacy,'id'),'Repeated reads do not migrate notes twice');
    $a=save_job_note($j,0,'First','First text');$b=save_job_note($j,0,'Second','Second text');
    save_job_note($j,$a,'Changed','Changed <text>',1,'blue');verify(job_note_color($j,$a)==='blue' && job_note_color($j,$b)==='yellow','Colors persist independently and old notes default to yellow');
    try{save_job_note($j,$a,'Changed','Changed <text>',2,'invalid');verify(false,'Invalid colors rejected');}catch(InvalidArgumentException $error){verify(true,'Invalid colors rejected');}verify(one('SELECT body FROM job_notes WHERE id = ?',[$b])['body']==='Second text','Editing one note preserves all other note bodies');
    denied(fn()=>save_job_note($j,$a,'Stale','Stale overwrite',1),409,'Concurrent changes cannot silently overwrite a note');
    denied(fn()=>delete_job_note($other,$a,2),404,'Note deletion cannot cross job boundaries');
    delete_job_note($j,(int)$legacy[0]['id'],1);verify(one('SELECT notes FROM jobs WHERE id = ?',[$j['id']])['notes']==='' && count(job_notes($j))===3,'Deleted imported note does not return on subsequent reads');
    change_job_note_color($j,$a,'green');verify(job_note_color($j,$a)==='green' && (int)one('SELECT revision FROM job_notes WHERE id = ?',[$a])['revision']===2,'Direct color change preserves content revisions');
    denied(fn()=>change_job_note_color($other,$a,'red'),404,'Direct color changes cannot cross job boundaries');
    $creation=create_scoped_note($j,str_repeat('d',32),'Created once','Body','blue');$noteCount=count(job_notes($j));
    verify(create_scoped_note($j,str_repeat('d',32),'Retry','Changed','red')===$creation&&count(job_notes($j))===$noteCount&&one('SELECT body FROM job_notes WHERE id = ?',[$creation])['body']==='Body','Retried job-note creation returns the original without overwriting');
    delete_job_note($j,$creation,1);denied(fn()=>create_scoped_note($j,str_repeat('d',32),'Retry','Body','blue'),404,'Deleted notes cannot be recreated through old retry keys');
    $before=array_map('intval',array_column(job_notes($j),'id'));$sorted=array_reverse($before);
    reorder_job_notes($j,$sorted,$before);verify(array_map('intval',array_column(job_notes($j),'id'))===$sorted,'Saved note order survives subsequent reads');
    verify((int)one('SELECT revision FROM job_notes WHERE id = ?',[$a])['revision']===2,'Sorting does not invalidate content-edit revisions');
    denied(fn()=>reorder_job_notes($j,$before,$before),409,'Stale sorting cannot overwrite another saved order');
    $alien=save_job_note($other,0,'Other','Other body');$invalid=$sorted;$invalid[0]=$alien;denied(fn()=>reorder_job_notes($j,$invalid,$sorted),409,'Sorting rejects note IDs from another job');
    try{reorder_job_notes($j,[$a,$a],$sorted);verify(false,'Duplicate sort IDs rejected');}catch(InvalidArgumentException $error){verify(true,'Duplicate sort IDs rejected');}
    $sourceBodies=array_column(job_notes($j),'body');
    $post=$_POST;$_POST=['title'=>'Copied notes'];$copy=duplicate_production($p,$admin);$_POST=$post;
    $copyJob=one('SELECT * FROM jobs WHERE production_id = ? ORDER BY id LIMIT 1',[$copy]);$copied=job_notes($copyJob);verify(count($copied)===3 && array_column($copied,'body')===$sourceBodies,'Production duplication copies independent notes in their saved order');
    foreach($copied as $index=>$note)verify(job_note_color($copyJob,(int)$note['id'])===job_note_color($j,(int)$sorted[$index]),'Duplicated notes preserve colors');
    save_job_note($copyJob,(int)$copied[0]['id'],'Copy','Only copy changed',1);verify(array_column(job_notes($j),'body')===$sourceBodies,'Copied notes are independent of their source');
    ob_start();render_job_summary(job((int)$j['id'],$pid),$admin);$html=ob_get_clean();verify(str_contains($html,'data-job-note-form')&&str_contains($html,'Changed &lt;text&gt;')&&str_contains($html,'data-confirm='),'Note board renders escaped independent forms and deletion confirmation');
    ob_start();render_job_summary($j,['role'=>'freelancer']);$html=ob_get_clean();verify(!str_contains($html,'data-job-note-form')&&!str_contains($html,'data-note-drag')&&str_contains($html,'Changed &lt;text&gt;'),'Freelancer note board remains read-only');
    $copyJobId=(int)$copyJob['id'];delete_production_scope(production($copy,$admin),null);verify(!one('SELECT id FROM job_notes WHERE job_id = ?',[$copyJobId]),'Deleting a production removes only its own notes');
    delete_production_scope($p,null);
}

function run_production_note_checks(array $admin): void {
    query('INSERT INTO productions (title,notes,rider,created_by) VALUES (?, ?, ?, ?)', ['Production notes','Legacy production','Legacy technical',$admin['id']]);$id=(int)db()->lastInsertId();$p=production($id,$admin);
    $legacy=production_notes($p);verify(count($legacy)===2 && count(production_notes($p))===2,'Production legacy notes migrate exactly once');
    $a=save_production_note($p,0,'Production only','Own body',0,'purple');$b=save_production_note($p,0,'Second','Second body');
    save_production_note($p,$a,'Updated','Updated body',1);change_production_note_color($p,$a,'blue');
    verify(production_note_color($p,$a)==='blue' && (int)one('SELECT revision FROM production_notes WHERE id = ?',[$a])['revision']===2,'Production colors preserve text revisions');
    denied(fn()=>save_production_note($p,$a,'Stale','Stale',1),409,'Production notes reject stale edits');
    $creation=create_scoped_note(production_note_scope($p),str_repeat('d',32),'Created once','Body','blue');$noteCount=count(production_notes($p));
    verify(create_scoped_note(production_note_scope($p),str_repeat('d',32),'Retry','Changed','red')===$creation&&count(production_notes($p))===$noteCount,'Production creation retries are idempotent');delete_production_note($p,$creation,1);
    $before=array_map('intval',array_column(production_notes($p),'id'));$sorted=array_reverse($before);reorder_production_notes($p,$sorted,$before);
    verify(array_map('intval',array_column(production_notes($p),'id'))===$sorted,'Production note ordering persists');
    delete_production_note($p,(int)$legacy[0]['id'],1);verify(count(production_notes($p))===3 && one('SELECT notes FROM productions WHERE id = ?',[$id])['notes']==='','Deleted migrated production note never reappears');
    $source=production_notes($p);$post=$_POST;$_POST=['title'=>'Copied production notes'];$copy=duplicate_production(production($id,$admin),$admin);$_POST=$post;$cp=production($copy,$admin);$copied=production_notes($cp);
    verify(array_column($source,'body')===array_column($copied,'body'),'Production duplication preserves note order and bodies');
    foreach($source as $index=>$note)verify(production_note_color($p,(int)$note['id'])===production_note_color($cp,(int)$copied[$index]['id']),'Production copy retains note colors');
    denied(fn()=>change_production_note_color($cp,$a,'red'),404,'Production note color updates cannot cross production scopes');
    ob_start();render_job_summary(production_note_scope($p),$admin);$html=ob_get_clean();verify(str_contains($html,'data-production-note-board')&&str_contains($html,'data-note-new')&&!str_contains($html,'<dialog')&&!str_contains($html,'<details')&&!str_contains($html,'name="job_id"'),'Production board uses inline creation and production-only forms');
    ob_start();render_job_summary(production_note_scope($p),['role'=>'freelancer']);$html=ob_get_clean();verify(!str_contains($html,'data-note-open')&&!str_contains($html,'data-note-color-form')&&!str_contains($html,'contenteditable='),'Freelancers read production notes without edit controls');
    delete_production_scope($p,null);verify(!one('SELECT id FROM production_notes WHERE production_id = ?',[$id])&&!one('SELECT setting_key FROM settings WHERE setting_key = ?',['production_note_colors_'.$id]),'Production deletion cleans its notes and colors');
    verify(count(production_notes($cp))===3,'Deleting source leaves copied production notes intact');delete_production_scope($cp,null);
}
