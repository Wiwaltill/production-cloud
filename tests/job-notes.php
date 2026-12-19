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
