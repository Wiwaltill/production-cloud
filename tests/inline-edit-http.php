<?php
declare(strict_types=1);

function run_inline_edit_checks(callable $request, callable $token): void {
    $today=production_today();$yesterday=(new DateTimeImmutable($today))->modify('-1 day')->format('Y-m-d');
    query('INSERT INTO productions (title, status, start_date, end_date, notes, rider, created_by) VALUES (?, ?, ?, ?, ?, ?, 1)', ['Automatic status','planning',$today,$today,'Notes retained','']);$autoId=(int)db()->lastInsertId();
    $r=$request('/index.php?page=production&id='.$autoId);$autoCsrf=$token($r['body']);
    verify(one('SELECT status FROM productions WHERE id = ?',[$autoId])['status']==='running' && str_contains($r['body'],'In Durchführung'),'Opening a dated production automatically persists running status');
    $r=$request('/index.php?page=production&id='.$autoId,['action'=>'production_update','csrf'=>$autoCsrf,'production_id'=>$autoId,'title'=>'Automatic status','status'=>'planning','start_date'=>$yesterday,'end_date'=>$yesterday,'notes'=>'Notes retained'],null,true);
    verify($r['status']===200 && ($r['json']['fields']['status']??'')==='completed' && one('SELECT status FROM productions WHERE id = ?',[$autoId])['status']==='completed','Background details save immediately returns canonical completed status');
    query('DELETE FROM productions WHERE id = ?',[$autoId]);
    $before = one('SELECT * FROM productions WHERE id = 2');
    $r = $request('/index.php?page=production&id=2'); $csrf = $token($r['body']);
    verify(str_contains($r['body'], 'data-inline-save') && str_contains($r['body'], 'data-production-summary'), 'Production details render background-save form and independent display');
    $form = ['action' => 'production_update', 'csrf' => $csrf, 'production_id' => 2, 'title' => 'Async <production>', 'customer' => 'Customer', 'contact' => 'Test contact', 'location' => 'Test venue', 'start_date' => '2026-12-01', 'end_date' => '2026-12-02', 'status' => 'archived', 'notes' => '<script>not executable</script>'];
    $r = $request('/index.php?page=production&id=2', $form, null, true);
    $html = implode(' ', array_column($r['json']['patches'] ?? [], 'html'));
    verify($r['status'] === 200 && $r['json']['ok'] && str_contains($html, 'Async &lt;production&gt;') && str_contains($html, '&lt;script&gt;') && !str_contains($html, '<script>') && str_contains($html, 'Wieder aktivieren'), 'Background production save returns escaped heading details archive state and updated delete confirmation');
    $r = $request('/index.php?page=production&id=2', array_replace($form, ['end_date' => '2026-11-01']), null, true);
    verify($r['status'] === 422 && $r['json']['ok'] === false && production(2, ['id' => 1, 'role' => 'admin'])['end_date'] === '2026-12-02', 'Background production validation returns JSON without changing saved data');
    $r = $request('/index.php?page=production&id=2', array_replace($form, ['csrf' => 'invalid']), null, true);
    verify($r['status'] === 403 && $r['json']['ok'] === false, 'Background details save requires CSRF');
    query("INSERT INTO jobs (production_id, title, discipline, notes, rider) VALUES (2, 'Async job', 'general', '', '')");
    $jobId = (int)db()->lastInsertId();
    $jobForm = ['action' => 'job_update', 'csrf' => $csrf, 'production_id' => 2, 'job_id' => $jobId, 'title' => '', 'discipline' => 'lighting', 'notes' => 'Updated notes'];
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, $jobForm, null, true);
    $html = implode(' ', array_column($r['json']['patches'] ?? [], 'html'));
    verify($r['status'] === 200 && $r['json']['fields']['title'] === 'Licht' && str_contains($html, 'Updated notes') && str_contains($html, 'data-job-tabs') && str_contains($html, 'aria-current="page"'), 'Background job save refreshes canonical name notes and selected navigation tab');
    $r = $request('/index.php?page=production&id=1', array_replace($jobForm, ['production_id' => 1]), null, true);
    verify($r['status'] === 404 && $r['json']['ok'] === false, 'Background job save rejects another production scope');
    $material = ['action' => 'material_save', 'csrf' => $csrf, 'production_id' => 2, 'job_id' => $jobId, 'name' => 'Async material', 'quantity' => '2,5', 'unit' => 'm', 'note' => 'Initial'];
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, $material, null, true);
    $materialId = $r['json']['material']['id'];
    verify($r['status'] === 200 && $r['json']['material']['count'] === 1 && str_contains($r['json']['material']['row'], '2,5') && str_contains($r['json']['material']['row'], 'data-material-id="' . $materialId . '"'), 'Background material insertion returns only the new row and updated count');
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, $material + ['material_id' => 1], null, true);
    verify($r['status'] === 404 && one('SELECT name FROM materials WHERE id = 1')['name'] !== 'Async material', 'Material update rejects a row belonging to a different job');
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, array_replace($material, ['material_id' => $materialId, 'name' => 'Edited material', 'quantity' => '0']), null, true);
    verify($r['status'] === 422 && one('SELECT name FROM materials WHERE id = ?', [$materialId])['name'] === 'Async material', 'Invalid background material quantity preserves saved row');
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, array_replace($material, ['material_id' => $materialId, 'name' => 'Edited material', 'quantity' => '3']), null, true);
    verify($r['status'] === 200 && $r['json']['material']['count'] === 1 && str_contains($r['json']['material']['row'], 'Edited material'), 'Background material editing replaces just the saved row');
    $delete = ['action' => 'material_delete', 'csrf' => $csrf, 'production_id' => 2, 'job_id' => $jobId, 'material_id' => 1];
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, $delete, null, true);
    verify($r['status'] === 404 && one('SELECT id FROM materials WHERE id = 1') !== null, 'Background material deletion rejects a different job row');
    $r = $request('/index.php?page=production&id=2&job=' . $jobId, array_replace($delete, ['material_id' => $materialId]), null, true);
    verify($r['status'] === 200 && $r['json']['material']['row'] === null && $r['json']['material']['count'] === 0 && !one('SELECT id FROM materials WHERE id = ?', [$materialId]), 'Background deletion removes the targeted row and reports an empty list');
    query('DELETE FROM jobs WHERE id = ?', [$jobId]);
    query('UPDATE productions SET title = ?, customer = ?, location = ?, contact = ?, start_date = ?, end_date = ?, status = ?, notes = ?, rider = ? WHERE id = 2', array_map(fn($key) => $before[$key], ['title', 'customer', 'location', 'contact', 'start_date', 'end_date', 'status', 'notes', 'rider']));
}
