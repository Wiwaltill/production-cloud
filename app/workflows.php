<?php
declare(strict_types=1);

function default_job_templates(): array {
    return [
        ['id' => 'audio', 'name' => 'Beschallung', 'discipline' => 'audio'],
        ['id' => 'lighting', 'name' => 'Licht', 'discipline' => 'lighting'],
        ['id' => 'rigging', 'name' => 'Rigging', 'discipline' => 'roof'],
        ['id' => 'roof', 'name' => 'Dach', 'discipline' => 'roof'],
        ['id' => 'video', 'name' => 'Video', 'discipline' => 'video'],
        ['id' => 'wireless', 'name' => 'Funk & Frequenzen', 'discipline' => 'wireless'],
    ];
}
function job_templates(): array {
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['job_templates']);
    if (!$row) return default_job_templates();
    $templates = json_decode($row['setting_value'], true);
    if (!is_array($templates) || !array_is_list($templates) || count($templates) > 50) return default_job_templates();
    $ids = [];
    foreach ($templates as $t) {
        if (!is_array($t) || !is_string($t['id'] ?? null) || !preg_match('/^[a-z0-9_-]{1,32}$/D', $t['id']) || isset($ids[$t['id']]) || !is_string($t['name'] ?? null) || trim($t['name']) === '' || strlen($t['name']) > 150 || !isset(DISCIPLINES[$t['discipline'] ?? ''])) return default_job_templates();
        $ids[$t['id']] = true;
    }
    return $templates;
}
function validate_job_templates(array $input, array $current): array {
    foreach (['template_id', 'template_name', 'template_discipline'] as $key) if (!isset($input[$key]) || !is_array($input[$key]) || count($input[$key]) > 100) throw new InvalidArgumentException('Bitte höchstens 50 Gewerk-Vorlagen anlegen.');
    if (array_keys($input['template_id']) !== array_keys($input['template_name']) || array_keys($input['template_name']) !== array_keys($input['template_discipline'])) throw new InvalidArgumentException('Die Vorlagenfelder passen nicht zusammen.');
    $deleted = $input['template_delete'] ?? [];
    if (!is_array($deleted)) throw new InvalidArgumentException('Ungültige Vorlagenauswahl.');
    $known = array_column($current, null, 'id'); $result = []; $seen = []; $names = [];
    foreach ($input['template_name'] as $i => $name) {
        $id = $input['template_id'][$i]; $discipline = $input['template_discipline'][$i];
        if (!is_string($id) || !is_string($name) || !is_string($discipline)) throw new InvalidArgumentException('Ungültige Vorlage.');
        if ($id !== '' && (!isset($known[$id]) || isset($seen[$id]))) throw new InvalidArgumentException('Vorlage nicht gefunden oder doppelt angegeben.');
        $seen[$id] = true;
        if ($id !== '' && in_array($id, $deleted, true)) continue;
        $name = trim($name);
        if ($id === '' && $name === '') continue;
        if ($name === '' || strlen($name) > 150 || !isset(DISCIPLINES[$discipline])) throw new InvalidArgumentException('Jede Vorlage benötigt einen Namen (bis 150 Zeichen) und ein gültiges Gewerk.');
        if (isset($names[strtolower($name)])) throw new InvalidArgumentException('Bitte unterschiedliche Namen für deine Vorlagen verwenden.');
        $names[strtolower($name)] = true;
        $result[] = ['id' => $id ?: bin2hex(random_bytes(8)), 'name' => $name, 'discipline' => $discipline];
    }
    if (count($result) > 50) throw new InvalidArgumentException('Bitte höchstens 50 Gewerk-Vorlagen anlegen.');
    return $result;
}
function new_job_values(array $templates): array {
    $id = text_input('template_id', 32); $title = text_input('title');
    if ($id !== '') {
        $template = array_column($templates, null, 'id')[$id] ?? null;
        if (!$template) throw new InvalidArgumentException('Diese Gewerk-Vorlage ist nicht mehr verfügbar. Bitte die Seite neu laden.');
        return [$title ?: $template['name'], $template['discipline']];
    }
    $discipline = choice('discipline', DISCIPLINES);
    return [$title ?: DISCIPLINES[$discipline], $discipline];
}
function category_rules(): array {
    static $rules;
    return $rules ??= json_decode(file_get_contents(dirname(__DIR__) . '/public/assets/category-rules.json'), true, 512, JSON_THROW_ON_ERROR);
}
function infer_document_category(string $name, string $mime): string {
    if (str_starts_with($mime, 'image/')) return 'photo';
    $name = strtolower($name); $rules = category_rules();
    foreach ($rules['extensions'] as $category => $extensions) foreach ($extensions as $extension) if (str_ends_with($name, $extension)) return $category;
    foreach ($rules['keywords'] as $category => $words) foreach ($words as $word) if (str_contains($name, $word)) return $category;
    foreach ($rules['fallback_extensions'] as $category => $extensions) foreach ($extensions as $extension) if (str_ends_with($name, $extension)) return $category;
    return 'other';
}
function document_title(string $name): string {
    $characters = preg_split('//u', $name, -1, PREG_SPLIT_NO_EMPTY);
    if ($characters === false) return 'Datei';
    $title = '';
    foreach ($characters as $character) {
        if (strlen($title . $character) > 200) break;
        $title .= $character;
    }
    return $title ?: 'Datei';
}
function document_uploads_received(): array {
    $file = $_FILES['file'] ?? null;
    if (!$file || !is_array($file) || !is_array($file['name'] ?? null)) return [upload_received()];
    $indices = array_keys($file['name']);
    if (count($indices) < 1 || count($indices) > 20) throw new InvalidArgumentException('Bitte zwischen einer und 20 Dateien auswählen.');
    foreach (['tmp_name', 'error', 'size'] as $key) if (!is_array($file[$key] ?? null) || array_keys($file[$key]) !== $indices) throw new InvalidArgumentException('Ungültiger Mehrfachupload.');
    $files = [];
    foreach ($indices as $i) $files[] = validate_received_upload(['name' => $file['name'][$i], 'tmp_name' => $file['tmp_name'][$i], 'error' => $file['error'][$i], 'size' => $file['size'][$i]]);
    return $files;
}
