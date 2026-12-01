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
            }
            db()->commit();
        } catch (Throwable $error) { if (db()->inTransaction()) db()->rollBack(); throw $error; }
        // Metadata is committed first. A cleanup failure can leave a private orphan,
        // but must never leave a surviving document pointing to a removed blob.
        $cleaned = remove_unreferenced_blobs($keys);
        return ['removed' => $removed, 'cleaned' => $cleaned];
    });
}
