<?php
declare(strict_types=1);

function document_latest(int $id): ?array {
    return one('SELECT v.*, d.production_id, d.job_id, d.title FROM file_versions v JOIN documents d ON d.id = v.document_id WHERE d.id = ? ORDER BY v.version DESC LIMIT 1', [$id]);
}
function model_extension(string $name): string { return strtolower(pathinfo($name, PATHINFO_EXTENSION)); }
function document_model(array $d): ?array {
    $v = document_latest((int)$d['id']);
    if (!$v) return null;
    if (in_array(model_extension($v['original_name']), ['mvr','glb'], true)) return $v;
    if (model_extension($v['original_name']) !== 'vwx') return null;
    $id = (int)(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['model_preview_' . $d['id']])['setting_value'] ?? 0);
    $preview = $id ? document_latest($id) : null;
    return $preview && (int)$preview['production_id'] === (int)$d['production_id'] && in_array(model_extension($preview['original_name']), ['mvr','glb'], true) ? $preview : null;
}
function save_model_preview(array $d, int $previewId): void {
    $original = document_latest((int)$d['id']);
    if (!$original || model_extension($original['original_name']) !== 'vwx') throw new InvalidArgumentException('Eine 3D-Vorschau kann einer Vectorworks-Datei zugeordnet werden.');
    if ($previewId) {
        $preview = document_latest($previewId);
        if (!$preview || (int)$preview['production_id'] !== (int)$d['production_id'] || !in_array(model_extension($preview['original_name']), ['mvr','glb'], true)) throw new InvalidArgumentException('Bitte eine MVR- oder GLB-Datei dieser Produktion auswählen.');
        setting_write('model_preview_' . $d['id'], (string)$previewId);
    } else query('DELETE FROM settings WHERE setting_key = ?', ['model_preview_' . $d['id']]);
}
function render_model_preview(array $d): void {
    $v = document_model($d);
    if ($v): ?><button type="button" class="btn btn-outline-secondary btn-sm" data-model-preview data-model-url="<?= e(url(['page'=>'download','version'=>$v['id']])) ?>" data-model-format="<?= e(model_extension($v['original_name'])) ?>" data-model-title="<?= e($d['title']) ?>">3D ansehen</button><?php endif;
}
function render_model_assignment(array $d, array $latest): void {
    if (model_extension($latest['original_name']) !== 'vwx') return;
    $current = document_model($d);
    $choices = all('SELECT * FROM documents WHERE production_id = ? AND id <> ? ORDER BY title', [$d['production_id'],$d['id']]); ?>
<details class="mt-3"><summary class="text-primary small">3D-Vorschau zuordnen</summary>
<?php form_start('model_preview', ['id'=>$d['production_id']], $d['job_id'] ? ['id'=>$d['job_id']] : null); ?>
<input type="hidden" name="document_id" value="<?= (int)$d['id'] ?>"><label class="form-label d-block">MVR- oder GLB-Datei dieser Produktion<select class="form-select" name="preview_id"><option value="0">Keine Vorschau</option><?php foreach($choices as $choice): $v=document_latest((int)$choice['id']); if(!$v || !in_array(model_extension($v['original_name']),['mvr','glb'],true)) continue; ?><option value="<?= (int)$choice['id'] ?>"<?= $current && (int)$current['document_id']===(int)$choice['id']?' selected':'' ?>><?= e($choice['title'].' · '.$v['original_name']) ?></option><?php endforeach ?></select></label><p class="small text-body-secondary">Lade zuerst den 3D-Export hoch. Es wird jeweils seine neueste Version angezeigt; die Vectorworks-Originaldatei bleibt erhalten.</p><button class="btn btn-outline-secondary btn-sm">Zuordnung speichern</button></form></details>
<?php }
