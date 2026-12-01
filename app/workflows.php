<?php
declare(strict_types=1);

function discipline_records(): array {
    $defaults = [];
    foreach (DISCIPLINES as $id => $name) $defaults[] = ['id' => $id, 'name' => $name, 'active' => true];
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['disciplines']);
    if (!$row) return $defaults;
    $records = json_decode($row['setting_value'], true);
    if (!is_array($records) || !array_is_list($records) || count($records) > 50 || !$records) return $defaults;
    $seen = []; $active = false;
    foreach ($records as $record) {
        if (!is_array($record) || !is_string($record['id'] ?? null) || !preg_match('/^[a-z0-9_-]{1,30}$/D', $record['id']) || isset($seen[$record['id']]) || !is_string($record['name'] ?? null) || trim($record['name']) === '' || strlen($record['name']) > 150 || !is_bool($record['active'] ?? null)) return $defaults;
        $seen[$record['id']] = true; $active = $active || $record['active'];
    }
    return $active ? $records : $defaults;
}
function disciplines(bool $includeInactive = false): array {
    $values = [];
    foreach (discipline_records() as $record) if ($includeInactive || $record['active']) $values[$record['id']] = $record['name'] . (!$record['active'] ? ' (inaktiv)' : '');
    return $values;
}
function discipline_label(string $id): string { return disciplines(true)[$id] ?? DISCIPLINES[$id] ?? $id; }
function job_discipline_options(string $current): array {
    $options = disciplines();
    if (!isset($options[$current])) $options[$current] = discipline_label($current);
    return $options;
}
function validate_disciplines(array $input, array $current): array {
    $ids = $input['discipline_id'] ?? null; $names = $input['discipline_name'] ?? null; $active = $input['discipline_active'] ?? [];
    if (!is_array($ids) || !is_array($names) || !is_array($active) || count($ids) > 100 || array_keys($ids) !== array_keys($names)) throw new InvalidArgumentException('Ungültige Gewerkliste. Bitte höchstens 50 Gewerke anlegen.');
    $known = array_column($current, null, 'id'); $seen = []; $labels = []; $result = [];
    foreach ($ids as $i => $id) {
        $name = $names[$i];
        if (!is_string($id) || !is_string($name)) throw new InvalidArgumentException('Ungültiges Gewerk.');
        $name = trim($name);
        if ($id === '' && $name === '') continue;
        if ($id !== '' && (!isset($known[$id]) || isset($seen[$id]))) throw new InvalidArgumentException('Gewerk nicht gefunden oder doppelt angegeben. Bitte die Seite neu laden.');
        if ($name === '' || strlen($name) > 150) throw new InvalidArgumentException('Jedes Gewerk benötigt einen Namen mit höchstens 150 Zeichen.');
        if (isset($labels[strtolower($name)])) throw new InvalidArgumentException('Bitte unterschiedliche Gewerknamen verwenden.');
        $labels[strtolower($name)] = true;
        if ($id !== '') $seen[$id] = true;
        $result[] = ['id' => $id ?: 'd_' . bin2hex(random_bytes(8)), 'name' => $name, 'active' => $id === '' || in_array($id, $active, true)];
    }
    if (count($seen) !== count($known)) throw new InvalidArgumentException('Gewerke können deaktiviert, aber nicht aus bestehenden Zuordnungen gelöscht werden. Bitte die Seite neu laden.');
    if (count($result) > 50 || !array_filter($result, fn($record) => $record['active'])) throw new InvalidArgumentException('Bitte mindestens ein aktives und höchstens 50 Gewerke vorsehen.');
    return $result;
}
function active_job_templates(): array {
    $active = disciplines();
    return array_values(array_filter(job_templates(), fn($template) => isset($active[$template['discipline']])));
}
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
    $ids = []; $knownDisciplines = disciplines(true);
    foreach ($templates as $t) {
        if (!is_array($t) || !is_string($t['id'] ?? null) || !preg_match('/^[a-z0-9_-]{1,32}$/D', $t['id']) || isset($ids[$t['id']]) || !is_string($t['name'] ?? null) || trim($t['name']) === '' || strlen($t['name']) > 150 || !isset($knownDisciplines[$t['discipline'] ?? ''])) return default_job_templates();
        $ids[$t['id']] = true;
    }
    return $templates;
}
function validate_job_templates(array $input, array $current, array $available = DISCIPLINES): array {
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
        if ($name === '' || strlen($name) > 150 || !isset($available[$discipline])) throw new InvalidArgumentException('Jede Vorlage benötigt einen Namen (bis 150 Zeichen) und ein gültiges Gewerk.');
        if (isset($names[strtolower($name)])) throw new InvalidArgumentException('Bitte unterschiedliche Namen für deine Vorlagen verwenden.');
        $names[strtolower($name)] = true;
        $result[] = ['id' => $id ?: bin2hex(random_bytes(8)), 'name' => $name, 'discipline' => $discipline];
    }
    if (count($result) > 50) throw new InvalidArgumentException('Bitte höchstens 50 Gewerk-Vorlagen anlegen.');
    return $result;
}
function new_job_values(array $templates, array $available = DISCIPLINES): array {
    $id = text_input('template_id', 32); $title = text_input('title');
    if ($id !== '') {
        $template = array_column($templates, null, 'id')[$id] ?? null;
        if (!$template || !isset($available[$template['discipline']])) throw new InvalidArgumentException('Diese Gewerk-Vorlage ist nicht mehr verfügbar. Bitte die Seite neu laden.');
        return [$title ?: $template['name'], $template['discipline']];
    }
    $discipline = choice('discipline', $available);
    return [$title ?: $available[$discipline], $discipline];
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

function used_job_templates(array $jobs, array $templates): array {
    if (!$jobs) return [];
    $keys = array_map(fn($job) => 'job_template_' . $job['id'], $jobs);
    $metadata = array_column(all('SELECT setting_key, setting_value FROM settings WHERE setting_key IN (' . implode(',', array_fill(0, count($keys), '?')) . ')', $keys), 'setting_value', 'setting_key');
    $used = [];
    foreach ($templates as $template) foreach ($jobs as $job) {
        $source = $metadata['job_template_' . $job['id']] ?? null;
        if ($source === $template['id'] || ($source === null && $job['discipline'] === $template['discipline'] && $job['title'] === $template['name'])) { $used[$template['id']] = (int)$job['id']; break; }
    }
    return $used;
}
function create_production_job(array $p): bool {
    $templates = active_job_templates();
    [$title, $discipline] = new_job_values($templates, disciplines());
    $templateId = text_input('template_id', 32);
    $notes = text_input('notes', 200000); $rider = text_input('rider', 200000);
    db()->beginTransaction();
    try {
        if (!one('SELECT id FROM productions WHERE id = ? FOR UPDATE', [$p['id']])) fail(404, 'Produktion nicht gefunden.');
        $jobs = all('SELECT * FROM jobs WHERE production_id = ? ORDER BY id', [$p['id']]);
        $used = used_job_templates($jobs, $templates);
        $created = $templateId === '' || !isset($used[$templateId]);
        if ($created) {
            query('INSERT INTO jobs (production_id, title, discipline, notes, rider) VALUES (?, ?, ?, ?, ?)', [$p['id'], $title, $discipline, $notes, $rider]);
            $id = (int)db()->lastInsertId();
            if ($templateId !== '') setting_write('job_template_' . $id, $templateId);
        }
        db()->commit(); return $created;
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
}
