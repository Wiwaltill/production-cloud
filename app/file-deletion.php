<?php
declare(strict_types=1);

// Copies share immutable file blobs. Reference checks and copies use the same lock.
function with_file_reference_lock(callable $operation): mixed {
    $path = config()['storage'] . '/.file-references.lock';
    $lock = @fopen($path, 'c');
    if (!$lock) throw new RuntimeException('Dateispeicher konnte nicht gesperrt werden.');
    @chmod($path, 0600);
    try {
        if (!flock($lock, LOCK_EX)) throw new RuntimeException('Dateispeicher konnte nicht gesperrt werden.');
        return $operation();
    } finally { flock($lock, LOCK_UN); fclose($lock); }
}
function document_version_counter(int $documentId): int {
    $stored = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['document_version_' . $documentId]);
    $current = one('SELECT MAX(version) n FROM file_versions WHERE document_id = ?', [$documentId]);
    return max(0, (int)($stored['setting_value'] ?? 0), (int)($current['n'] ?? 0));
}
function remove_unreferenced_blobs(array $keys): bool {
    $complete = true;
    foreach (array_unique($keys) as $key) {
        if (!preg_match('/^[a-f0-9]{64}$/D', $key)) continue;
        if (one('SELECT id FROM file_versions WHERE storage_key = ? LIMIT 1', [$key]) || one('SELECT setting_key FROM settings WHERE setting_value = ? LIMIT 1', [$key])) continue;
        $path = storage_path($key);
        if (is_file($path) && !@unlink($path)) { $complete = false; error_log('Production Cloud: unreferenced file could not be removed.'); }
    }
    return $complete;
}
function delete_document_upload(array $p, ?array $j, int $documentId, ?int $versionId): array {
    return with_file_reference_lock(function () use ($p, $j, $documentId, $versionId): array {
        db()->beginTransaction(); $keys = [];
        try {
            $document = one('SELECT * FROM documents WHERE id = ? AND production_id = ? FOR UPDATE', [$documentId, $p['id']]);
            if (!$document || (int)($document['job_id'] ?? 0) !== (int)($j['id'] ?? 0)) fail(404, 'Dokument gehört nicht zu diesem Bereich oder wurde bereits gelöscht.');
            if ($versionId !== null) {
                $version = one('SELECT * FROM file_versions WHERE id = ? AND document_id = ?', [$versionId, $documentId]);
                if (!$version) fail(404, 'Dateiversion nicht gefunden.');
                // Keep a high-water mark: deleting v3 must not make the next upload v3 again.
                setting_write('document_version_' . $documentId, (string)document_version_counter($documentId));
                $keys[] = $version['storage_key'];
                query('DELETE FROM file_versions WHERE id = ? AND document_id = ?', [$versionId, $documentId]);
                $removed = !one('SELECT id FROM file_versions WHERE document_id = ? LIMIT 1', [$documentId]);
            } else {
                $keys = array_column(all('SELECT storage_key FROM file_versions WHERE document_id = ?', [$documentId]), 'storage_key');
                $removed = true;
            }
            if ($removed) {
                query('DELETE FROM file_versions WHERE document_id = ?', [$documentId]);
                query('DELETE FROM documents WHERE id = ?', [$documentId]);
                query('DELETE FROM settings WHERE setting_key = ?', ['document_version_' . $documentId]);
                query('DELETE FROM settings WHERE setting_key = ? OR (setting_key LIKE ? ESCAPE \'!\' AND setting_value = ?)', ['model_preview_' . $documentId, 'model!_preview!_%', (string)$documentId]);
            }
            db()->commit();
        } catch (Throwable $error) { if (db()->inTransaction()) db()->rollBack(); throw $error; }
        // Metadata is committed first. A cleanup failure can leave a private orphan,
        // but must never leave a surviving document pointing to a removed blob.
        $cleaned = remove_unreferenced_blobs($keys);
        return ['removed' => $removed, 'cleaned' => $cleaned];
    });
}

// Delete a complete scope atomically; copied productions keep their blob references.
function delete_production_scope(array $p, ?array $j): bool {
    return with_file_reference_lock(function () use ($p, $j): bool {
        db()->beginTransaction();
        try {
            if (!one('SELECT id FROM productions WHERE id = ? FOR UPDATE', [$p['id']])) fail(404, 'Produktion nicht gefunden.');
            if ($j && !one('SELECT id FROM jobs WHERE id = ? AND production_id = ? FOR UPDATE', [$j['id'], $p['id']])) fail(404, 'Unterjob nicht gefunden.');
            $params = [$p['id']];
            $where = 'production_id = ?';
            if ($j) { $where .= ' AND job_id = ?'; $params[] = $j['id']; }
            $documents = all('SELECT id FROM documents WHERE ' . $where . ' FOR UPDATE', $params);
            $keys = [];
            foreach ($documents as $document) {
                foreach (all('SELECT storage_key FROM file_versions WHERE document_id = ?', [$document['id']]) as $version) $keys[] = $version['storage_key'];
                query('DELETE FROM file_versions WHERE document_id = ?', [$document['id']]);
                query('DELETE FROM settings WHERE setting_key = ?', ['document_version_' . $document['id']]);
                query('DELETE FROM settings WHERE setting_key = ? OR (setting_key LIKE ? ESCAPE \'!\' AND setting_value = ?)', ['model_preview_' . $document['id'], 'model!_preview!_%', (string)$document['id']]);
            }
            query('DELETE FROM documents WHERE ' . $where, $params);
            $jobs = $j ? [$j] : all('SELECT id FROM jobs WHERE production_id = ?', [$p['id']]);
            foreach ($jobs as $job) {
                query('DELETE FROM materials WHERE job_id = ?', [$job['id']]);
                query('DELETE FROM settings WHERE setting_key = ?', ['job_template_' . $job['id']]);
                query('DELETE FROM settings WHERE setting_key = ?', ['job_notes_migrated_' . $job['id']]);
                query('DELETE FROM settings WHERE setting_key = ?', ['job_note_order_' . $job['id']]);
                query('DELETE FROM settings WHERE setting_key = ?', ['job_note_colors_' . $job['id']]);
                query('DELETE FROM settings WHERE setting_key = ?', ['job_note_creations_' . $job['id']]);
            }
            if ($j) query('DELETE FROM jobs WHERE id = ? AND production_id = ?', [$j['id'], $p['id']]);
            else {
                foreach(['production_notes_migrated_','production_note_order_','production_note_colors_','production_note_creations_'] as $prefix)query('DELETE FROM settings WHERE setting_key = ?',[$prefix.$p['id']]);
                query('DELETE FROM jobs WHERE production_id = ?', [$p['id']]);
                query('DELETE FROM production_access WHERE production_id = ?', [$p['id']]);
                query('DELETE FROM productions WHERE id = ?', [$p['id']]);
            }
            db()->commit();
        } catch (Throwable $error) { if (db()->inTransaction()) db()->rollBack(); throw $error; }
        return remove_unreferenced_blobs($keys);
    });
}
