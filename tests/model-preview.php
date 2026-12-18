<?php
// Called only against the disposable MariaDB integration database.
function run_model_preview_checks(array $admin, string $key): void {
    query('INSERT INTO productions (title, notes, rider, created_by) VALUES (?, ?, ?, ?)', ['Viewer test', '', '', $admin['id']]);
    $pid=(int)db()->lastInsertId();$p=production($pid,$admin);
    $make=function(string $name,int $productionId) use($key,$admin): array {
        query('INSERT INTO documents (production_id, title, category) VALUES (?, ?, ?)',[$productionId,$name,'drawing']);$id=(int)db()->lastInsertId();
        query('INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) VALUES (?, 1, ?, ?, ?, 8, ?, ?, ?)',[$id,$name,$key,'application/octet-stream',hash('sha256','original'),'',$admin['id']]);
        return one('SELECT * FROM documents WHERE id = ?',[$id]);
    };
    $original=$make('Plan.vwx',$pid);$model=$make('Plan.glb',$pid);$mvr=$make('Plan.mvr',$pid);$wrong=$make('Other.glb',2);
    verify(document_model($original)===null,'Vectorworks without assignment has no preview');
    save_model_preview($original,(int)$model['id']);
    verify((int)document_model($original)['document_id']===(int)$model['id'],'GLB preview belongs to Vectorworks original');
    query('INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) SELECT document_id, 2, original_name, storage_key, mime, size, sha256, note, uploaded_by FROM file_versions WHERE document_id = ?',[$model['id']]);
    verify((int)document_model($original)['version']===2,'Assignment automatically follows newest preview version');
    try{save_model_preview($original,(int)$wrong['id']);verify(false,'Cross-production preview rejected');}catch(InvalidArgumentException $e){verify(true,'Cross-production preview rejected');}
    try{save_model_preview($original,(int)$original['id']);verify(false,'Non-model preview rejected');}catch(InvalidArgumentException $e){verify(true,'Non-model preview rejected');}
    ob_start();render_document_card($original,$admin);$html=ob_get_clean();
    verify(str_contains($html,'data-model-preview') && str_contains($html,'name="preview_id"'),'Original shows viewer and assignment controls');
    $reader=['role'=>'freelancer'];ob_start();render_document_card($original,$reader);$html=ob_get_clean();
    verify(str_contains($html,'data-model-preview')&&!str_contains($html,'name="preview_id"'),'Readers can view without changing assignment');
    $post=$_POST;$_POST=['title'=>'Viewer copy','include_files'=>'1'];$copy=duplicate_production($p,$admin);$_POST=$post;
    $copied=one('SELECT * FROM documents WHERE production_id = ? AND title = ?',[$copy,'Plan.vwx']);
    verify((int)document_model($copied)['production_id']===$copy,'Copied preview points to copied production');
    delete_document_upload($p,null,(int)$model['id'],null);
    verify(document_model($original)===null,'Deleting linked preview removes assignment safely');
    save_model_preview($original,(int)$mvr['id']);verify(model_extension(document_model($original)['original_name'])==='mvr','MVR preview can replace GLB assignment');
    save_model_preview($original,0);verify(document_model($original)===null,'Preview assignment can be removed');
    delete_production_scope($p,null);delete_production_scope(production($copy,$admin),null);
    delete_document_upload(production(2,$admin),null,(int)$wrong['id'],null);
}
