<?php
declare(strict_types=1);

function login_action(): void {
    if(!empty(portal_sso_config()['enabled']))throw new InvalidArgumentException('Bitte über das Produktionsportal anmelden.');
    $email = strtolower(text_input('email', 190, true));
    $password = (string)($_POST['password'] ?? '');
    $user = PortalLocalLogin\account(db(), $email);
    if ($user && portal_user_managed((int)$user['id'])) $user = null;
    $loginKey = hash('sha256', $user ? 'user:' . $user['id'] : 'email:' . $email);
    $now = time();
    query('DELETE FROM login_attempts WHERE last_attempt < ?', [$now - 86400]);
    $keys = [hash('sha256', 'ip:' . ($_SERVER['REMOTE_ADDR'] ?? 'local')) => 50, $loginKey => 10];
    ksort($keys);
    db()->beginTransaction();
    try {
        foreach ($keys as $key => $limit) {
            query('INSERT INTO login_attempts (fingerprint, attempts, last_attempt) VALUES (?, 0, ?) ON DUPLICATE KEY UPDATE fingerprint = VALUES(fingerprint)', [$key, $now]);
            $row = one('SELECT * FROM login_attempts WHERE fingerprint = ? FOR UPDATE', [$key]);
            if ($row['last_attempt'] < $now - 900) query('UPDATE login_attempts SET attempts = 0, last_attempt = ? WHERE fingerprint = ?', [$now, $key]);
            elseif ((int)$row['attempts'] >= $limit) throw new InvalidArgumentException('Zu viele Anmeldeversuche. Bitte in 15 Minuten erneut versuchen.');
            query('UPDATE login_attempts SET attempts = attempts + 1, last_attempt = ? WHERE fingerprint = ?', [$now, $key]);
        }
        db()->commit();
    } catch (Throwable $e) { db()->rollBack(); throw $e; }
    $fallback = '$2y$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2uheWG/igi';
    $valid = password_verify($password, $user['password_hash'] ?? $fallback);
    if (!$user || !$valid) throw new InvalidArgumentException('Benutzername, E-Mail oder Passwort ist falsch.');
    query('DELETE FROM login_attempts WHERE fingerprint = ?', [$loginKey]);
    if (password_needs_rehash($user['password_hash'], PASSWORD_DEFAULT)) {
        $user['password_hash'] = password_hash($password, PASSWORD_DEFAULT);
        query('UPDATE users SET password_hash = ? WHERE id = ?', [$user['password_hash'], $user['id']]);
    }
    unset($_SESSION['portal_auth'], $_SESSION['portal_subject'], $_SESSION['portal_service_menu'], $_SESSION['portal_login_pending'], $_SESSION['signed_out']);
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$user['id']; $_SESSION['auth_hash'] = hash('sha256', $user['password_hash']); $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $_SESSION['last_seen'] = time();
    $_SESSION['remember_requested'] = isset($_POST['remember']);
    if (!empty($_POST['remember']) && !$user['must_change_password']) remember_issue($user);
    else remember_forget();
    redirect($user['must_change_password'] ? ['page' => 'account'] : []);
}
function duplicate_production(array $p, array $user): int {
    return with_file_reference_lock(fn() => duplicate_production_unlocked($p, $user));
}
function duplicate_production_unlocked(array $p, array $user): int {
    $title = text_input('title', 200, true);
    $start = valid_date((string)($_POST['start_date'] ?? ''));
    $end = valid_date((string)($_POST['end_date'] ?? ''));
    if ($start && $end && $end < $start) throw new InvalidArgumentException('Das Enddatum muss nach dem Startdatum liegen.');
    ensure_job_notes_schema();ensure_production_notes_schema();
    db()->beginTransaction();
    try {
        query('INSERT INTO productions (title, customer, location, contact, start_date, end_date, status, notes, rider, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', [$title, $p['customer'], $p['location'], $p['contact'], $start, $end, dated_production_status('planning', $start, $end), $p['notes'], $p['rider'], $user['id']]);
        $newId = (int)db()->lastInsertId(); $mapping = [];
        migrate_production_notes($p);
        foreach(ordered_production_notes($p) as $note){query('INSERT INTO production_notes (production_id,title,body,legacy_field) VALUES (?, ?, ?, ?)',[$newId,$note['title'],$note['body'],$note['legacy_field']]);set_production_note_color(['id'=>$newId],(int)db()->lastInsertId(),production_note_color($p,(int)$note['id']));}
        setting_write('production_notes_migrated_'.$newId,'1');
        foreach (all('SELECT * FROM jobs WHERE production_id = ?', [$p['id']]) as $j) {
            query('INSERT INTO jobs (production_id, title, discipline, notes, rider) VALUES (?, ?, ?, ?, ?)', [$newId, $j['title'], $j['discipline'], $j['notes'], $j['rider']]);
            $newJob = (int)db()->lastInsertId(); $mapping[$j['id']] = $newJob;
            migrate_job_notes($j);
            foreach(ordered_job_notes($j) as $note){query('INSERT INTO job_notes (job_id,title,body,legacy_field) VALUES (?, ?, ?, ?)',[$newJob,$note['title'],$note['body'],$note['legacy_field']]);set_job_note_color(['id'=>$newJob],(int)db()->lastInsertId(),job_note_color($j,(int)$note['id']));}
            setting_write('job_notes_migrated_'.$newJob,'1');
            $source = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['job_template_' . $j['id']]);
            if ($source) setting_write('job_template_' . $newJob, $source['setting_value']);
            query('INSERT INTO materials (job_id, name, quantity, unit, note) SELECT ?, name, quantity, unit, note FROM materials WHERE job_id = ?', [$newJob, $j['id']]);
        }
        if (isset($_POST['include_files'])) {
            $documentMapping = [];
            foreach (all('SELECT * FROM documents WHERE production_id = ?', [$p['id']]) as $d) {
                // Copy current versions only. Physical immutable blobs can safely be shared.
                $v = one('SELECT * FROM file_versions WHERE document_id = ? ORDER BY version DESC LIMIT 1', [$d['id']]);
                if (!$v) continue;
                query('INSERT INTO documents (production_id, job_id, title, category) VALUES (?, ?, ?, ?)', [$newId, $d['job_id'] ? $mapping[$d['job_id']] : null, $d['title'], $d['category']]);
                $docId = (int)db()->lastInsertId(); $documentMapping[(int)$d['id']] = $docId;
                query('INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) VALUES (?, 1, ?, ?, ?, ?, ?, ?, ?)', [$docId, $v['original_name'], $v['storage_key'], $v['mime'], $v['size'], $v['sha256'], 'Aus Vorlage übernommen', $user['id']]);
            }
        }
        if (isset($documentMapping)) foreach ($documentMapping as $old => $new) {
            $linked = (int)(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['model_preview_' . $old])['setting_value'] ?? 0);
            if (isset($documentMapping[$linked])) setting_write('model_preview_' . $new, (string)$documentMapping[$linked]);
        }
        db()->commit(); return $newId;
    } catch (Throwable $e) { db()->rollBack(); throw $e; }
}
function upload_document(array $p, ?array $j, array $user): array {
    $files = document_uploads_received();
    $documentId = (int)($_POST['document_id'] ?? 0);
    if ($documentId && count($files) !== 1) throw new InvalidArgumentException('Für eine neue Version bitte genau eine Datei auswählen.');
    $note = text_input('version_note', 500); $title = text_input('title');
    $category = $documentId ? '' : (isset($_POST['category']) ? choice('category', ['auto' => 'Automatisch erkennen'] + CATEGORIES) : 'auto');
    $keys = []; $ids = [];
    db()->beginTransaction();
    try {
        if ($documentId) {
            $d = one('SELECT * FROM documents WHERE id = ? AND production_id = ? FOR UPDATE', [$documentId, $p['id']]);
            if (!$d || (int)($d['job_id'] ?? 0) !== (int)($j['id'] ?? 0)) throw new InvalidArgumentException('Dokument gehört nicht zu diesem Bereich.');
            $version = document_version_counter($documentId) + 1;
        }
        foreach ($files as $file) {
            $id = $documentId;
            if (!$id) {
                $documentName = count($files) === 1 && $title !== '' ? $title : document_title($file['name']);
                $detected = $category === 'auto' ? infer_document_category($file['name'], $file['mime']) : $category;
                query('INSERT INTO documents (production_id, job_id, title, category) VALUES (?, ?, ?, ?)', [$p['id'], $j['id'] ?? null, $documentName, $detected]);
                $id = (int)db()->lastInsertId();
            }
            setting_write('document_version_' . $id, (string)($documentId ? $version : 1));
            $ids[] = $id;
            $key = store_upload($file); $keys[] = $key;
            query('INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)', [$id, $documentId ? $version : 1, $file['name'], $key, $file['mime'], $file['size'], hash_file('sha256', storage_path($key)), $note, $user['id']]);
        }
        db()->commit();
        return $ids;
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); foreach ($keys as $key) unlink(storage_path($key)); throw $e; }
}
function handle_action(?array $user): void {
    csrf_check();
    $action = (string)($_POST['action'] ?? '');
    if ($action === 'login') { login_action(); return; }
    if ($action === 'password_forgot') { request_password_reset(); return; }
    if ($action === 'password_reset') { complete_password_reset(); return; }
    if (!$user) fail(401, 'Bitte zuerst anmelden.');
    if ($action === 'logout') { remember_forget(); $_SESSION = ['signed_out' => true]; session_regenerate_id(true); redirect(['page' => 'login']); }
    if ($action === 'portal_services_login') {
        remember_forget(); $_SESSION = []; session_regenerate_id(true);
        header('Location: ' . portal_sso_login_url(), true, 303); exit;
    }
    if ($action === 'portal_services_refresh') {
        $portal = portal_sso_config();
        if (!portal_sso_enabled($portal)) throw new InvalidArgumentException('Die Portalverbindung ist nicht aktiv.');
        unset($_SESSION['portal_service_menu']['refresh_after']);
        portal_sso_service_links($portal);
        redirect(array_intersect_key($_GET, array_flip(['page','view','id','job'])));
    }
    if ($action === 'local_username') {
        if (portal_accounts_locked() || portal_user_managed((int)$user['id'])) throw new InvalidArgumentException('Dieses Konto wird im Produktionsportal verwaltet.');
        PortalLocalLogin\saveUsername(db(), (int)$user['id'], $_POST['local_username'] ?? '');
        flash('Benutzername gespeichert.'); redirect(['page' => 'account']);
    }
    if ($action === 'password') {
        if (portal_accounts_locked() || portal_user_managed((int)$user['id'])) throw new InvalidArgumentException('Das Passwort wird im Produktionsportal verwaltet.');
        if (!password_verify((string)($_POST['current_password'] ?? ''), $user['password_hash'])) throw new InvalidArgumentException('Das aktuelle Passwort ist falsch.');
        $new = (string)($_POST['password'] ?? ''); password_validate($new);
        if ($new !== (string)($_POST['password_confirmation'] ?? '')) throw new InvalidArgumentException('Die neuen Passwörter stimmen nicht überein.');
        if (password_verify($new, $user['password_hash'])) throw new InvalidArgumentException('Bitte ein neues Passwort verwenden.');
        $newHash = password_hash($new, PASSWORD_DEFAULT);
        query('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [$newHash, $user['id']]);
        reset_revoke_user((int)$user['id']);
        remember_revoke_user((int)$user['id']);
        remember_forget();
        if ($user['must_change_password'] && !empty($_SESSION['remember_requested'])) remember_issue(array_replace($user, ['password_hash' => $newHash]));
        unset($_SESSION['remember_requested']);
        $_SESSION['auth_hash'] = hash('sha256', $newHash);
        session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(32)); flash('Passwort geändert.'); redirect();
    }
    if ($user['must_change_password']) fail(403, 'Bitte zuerst dein temporäres Passwort ändern.');
    if (in_array($action, ['portal_save', 'portal_test', 'portal_sync', 'portal_map'], true)) { portal_sso_action($action, $user); return; }
    if (in_array($action, ['avatar_upload','avatar_remove'], true) && (portal_accounts_locked() || portal_user_managed((int)$user['id']))) throw new InvalidArgumentException('Die Profilverwaltung erfolgt bei gekoppeltem SSO im Produktionsportal.');
    if ($action === 'portal_role') { portal_role_update($user, (int)($_POST['user_id'] ?? 0), (string)($_POST['role'] ?? ''),isset($_POST['status_present'])?isset($_POST['active']):null); flash('Rolle gespeichert.'); redirect((int)($_POST['user_id'] ?? 0) === (int)$user['id'] && ($_POST['role'] ?? '') !== 'admin' ? [] : ['page'=>'users']); }
    if ($action === 'avatar_upload') {
        $file = image_upload_received('avatar');
        $key = store_upload($file);
        try {
            // Always bind to the authenticated account, never a submitted user_id.
            setting_write('user_avatar_' . $user['id'], $key);
        } catch (Throwable $e) { unlink(storage_path($key)); throw $e; }
        flash('Profilbild gespeichert.'); redirect(['page' => 'account']);
    }
    if ($action === 'avatar_remove') {
        setting_write('user_avatar_' . $user['id'], '');
        flash('Profilbild entfernt.'); redirect(['page' => 'account']);
    }
    require_editor($user);
    if ($action === 'production_create') {
        $values = production_values(); $values[] = $user['id'];
        query('INSERT INTO productions (title, customer, location, contact, start_date, end_date, status, notes, rider, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', $values);
        flash('Produktion angelegt.'); redirect(['page' => 'production', 'id' => db()->lastInsertId()]);
    }
    if ($action === 'disciplines') {
        require_admin($user);
        $records = validate_disciplines($_POST, discipline_records());
        setting_write('disciplines', json_encode($records, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        flash('Gewerke gespeichert. Bestehende Unterjobs und Vorlagen behalten ihre Zuordnung.'); redirect(['page' => 'settings']);
    }
    if ($action === 'job_templates') {
        require_admin($user);
        $templates = validate_job_templates($_POST, job_templates(), disciplines(true));
        setting_write('job_templates', json_encode($templates, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR));
        flash('Gewerk-Vorlagen gespeichert. Bereits angelegte Unterjobs bleiben unverändert.'); redirect(['page' => 'settings']);
    }
    if ($action === 'mail_settings') {
        require_admin($user);
        $from = reset_mail_from(text_input('mail_from', 190, true));
        db()->beginTransaction();
        try { setting_write('mail_from', $from); db()->commit(); }
        catch (Throwable $e) { db()->rollBack(); throw $e; }
        flash('E-Mail-Einstellungen gespeichert.'); redirect(['page' => 'settings']);
    }
    if ($action === 'portal_design') { require_admin($user); portal_design_save($_POST); flash('Design gespeichert.'); redirect(['page'=>'settings']); }
    if ($action === 'settings') {
        require_admin($user);
        if (portal_sso_uses_branding()) throw new InvalidArgumentException('Der Firmenauftritt wird vom Portal übernommen. Bitte die Logo- und Farboptionen verwenden.');
        $name = text_input('company_name', 150);
        // Forms opened before this update do not yet contain app_name.
        $appName = array_key_exists('app_name', $_POST) ? text_input('app_name', 150, true) : settings()['app_name'];
        $accent = text_input('accent', 7, true);
        if (!preg_match('/^#[a-fA-F0-9]{6}$/D', $accent)) throw new InvalidArgumentException('Ungültige Akzentfarbe.');
        $headerColor = array_key_exists('header_color', $_POST) ? text_input('header_color', 7, true) : settings()['header_color'];
        if (!preg_match('/^#[a-fA-F0-9]{6}$/D', $headerColor)) throw new InvalidArgumentException('Ungültige Headerfarbe.');
        $logo = null;
        if (isset($_FILES['logo']) && $_FILES['logo']['error'] !== UPLOAD_ERR_NO_FILE) {
            $f = image_upload_received('logo');
            $logo = store_upload($f);
        }
        db()->beginTransaction();
        try {
            setting_write('app_name', $appName); setting_write('company_name', $name); setting_write('accent', $accent); setting_write('header_color', $headerColor);
            if ($logo !== null) setting_write('logo', $logo);
            elseif (isset($_POST['remove_logo'])) setting_write('logo', '');
            db()->commit();
        } catch (Throwable $e) {
            db()->rollBack();
            if ($logo !== null) unlink(storage_path($logo));
            throw $e;
        }
        flash('Erscheinungsbild gespeichert.'); redirect(['page' => 'settings']);
    }
    if (in_array($action, ['user_create', 'user_update', 'user_reset'], true)) {
        require_admin($user);
        if (portal_accounts_locked() || ($action !== 'user_create' && portal_user_managed((int)($_POST['user_id'] ?? 0)))) throw new InvalidArgumentException('Bei gekoppeltem SSO können hier nur Rollen geändert werden.');
        if ($action === 'user_create') {
            $email = strtolower(text_input('email', 190, true));
            if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Bitte eine gültige E-Mail-Adresse eingeben.');
            if (one('SELECT id FROM users WHERE email = ?', [$email])) throw new InvalidArgumentException('Diese E-Mail-Adresse ist bereits vergeben.');
            $temp = bin2hex(random_bytes(12));
            query('INSERT INTO users (name, email, password_hash, role) VALUES (?, ?, ?, ?)', [text_input('name', 150, true), $email, password_hash($temp, PASSWORD_DEFAULT), choice('role', ROLES)]);
            $_SESSION['temporary_password'] = ['email' => $email, 'password' => $temp];
        } else {
            $target = one('SELECT * FROM users WHERE id = ?', [(int)($_POST['user_id'] ?? 0)]);
            if (!$target) fail(404, 'Benutzer nicht gefunden.');
            if ((int)$target['id'] === (int)$user['id']) throw new InvalidArgumentException('Den eigenen Zugang bitte über „Mein Konto“ verwalten.');
            if ($action === 'user_reset') {
                if (portal_user_managed((int)$target['id'])) throw new InvalidArgumentException('Dieses Passwort wird im Produktionsportal verwaltet.');
                $temp = bin2hex(random_bytes(12));
                query('UPDATE users SET password_hash = ?, must_change_password = 1 WHERE id = ?', [password_hash($temp, PASSWORD_DEFAULT), $target['id']]);
                reset_revoke_user((int)$target['id']);
                remember_revoke_user((int)$target['id']);
                $_SESSION['temporary_password'] = ['email' => $target['email'], 'password' => $temp];
            } else {
                $role = choice('role', ROLES); $active = isset($_POST['active']) ? 1 : 0;
                db()->beginTransaction();
                try {
                    $admins = all("SELECT id FROM users WHERE role = 'admin' AND active = 1 FOR UPDATE");
                    if ($target['role'] === 'admin' && $target['active'] && ($role !== 'admin' || !$active) && count($admins) < 2) throw new InvalidArgumentException('Mindestens ein aktiver Administrator muss erhalten bleiben.');
                    query('UPDATE users SET role = ?, active = ? WHERE id = ?', [$role, $active, $target['id']]);
                    if (!$active) { remember_revoke_user((int)$target['id']); reset_revoke_user((int)$target['id']); }
                    db()->commit();
                } catch (Throwable $e) { db()->rollBack(); throw $e; }
            }
        }
        flash('Benutzerkonto aktualisiert. Temporäre Passwörter bitte über einen sicheren Kanal weitergeben.'); redirect(['page' => 'users']);
    }
    $p = production((int)($_POST['production_id'] ?? 0), $user);
    $j = (int)($_POST['job_id'] ?? 0) ? job((int)$_POST['job_id'], (int)$p['id']) : null;
    $destination = ['page' => 'production', 'id' => $p['id']]; if ($j) $destination['job'] = $j['id'];
    switch ($action) {
        case 'production_delete':
        case 'job_delete':
            if ($action === 'job_delete' && !$j) fail(404, 'Unterjob fehlt.');
            $cleaned = delete_production_scope($p, $action === 'job_delete' ? $j : null);
            flash(($action === 'job_delete' ? 'Unterjob' : 'Produktion') . ' endgültig gelöscht.' . ($cleaned ? '' : ' Einzelne Dateien konnten nicht bereinigt werden; bitte Serverprotokoll prüfen.'));
            redirect($action === 'job_delete' ? ['page' => 'production', 'id' => $p['id']] : []);
        case 'production_update':
            production_values($p);
            migrate_production_notes($p);db()->beginTransaction();
            try{$current=production_notes_lock((int)$p['id']);$values=production_values($current);$values[]=$p['id'];update_legacy_production_notes($current,$_POST);query('UPDATE productions SET title = ?, customer = ?, location = ?, contact = ?, start_date = ?, end_date = ?, status = ?, notes = ?, rider = ? WHERE id = ?', $values);db()->commit();}
            catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
            if (async_upload_request()) inline_edit_response($action, $p, $j, $user);
            break;
        case 'archive': query("UPDATE productions SET status = ? WHERE id = ?", [$p['status'] === 'archived' ? 'planning' : 'archived', $p['id']]); break;
        case 'duplicate': $id = duplicate_production($p, $user); flash('Produktion als neue Vorlage übernommen. Freigaben wurden nicht kopiert.'); redirect(['page' => 'production', 'id' => $id]);
        case 'job_create':
            $created = create_production_job($p);
            $message = $created ? 'Unterjob angelegt.' : 'Diese Vorlage ist bereits als Unterjob vorhanden.';
            if (async_upload_request()) job_creation_response($p, $message);
            flash($message); redirect(['page' => 'production', 'id' => $p['id']]);
        case 'job_update':
            if (!$j) fail(404, 'Unterjob fehlt.');
            $discipline = choice('discipline', job_discipline_options($j['discipline']));
            $title=text_input('title') ?: discipline_label($discipline);
            foreach(['notes','rider'] as $field)if(array_key_exists($field,$_POST))text_input($field,200000);
            migrate_job_notes($j);db()->beginTransaction();
            try{update_legacy_job_notes($j,$_POST);query('UPDATE jobs SET title = ?, discipline = ? WHERE id = ?', [$title,$discipline,$j['id']]);db()->commit();}
            catch(Throwable $error){if(db()->inTransaction())db()->rollBack();throw $error;}
            if (async_upload_request()) inline_edit_response($action, $p, $j, $user);
            break;
        case 'job_note_color':
            $scope=$j??production_note_scope($p);
            $id=(int)($_POST['note_id']??0);$color=text_input('note_color',20,true);
            note_scope_call($scope,'note_color_change',$id,$color);
            if(async_upload_request())json_response(['ok'=>true,'id'=>$id,'color'=>$color,'message'=>'Farbe gespeichert.']);
            break;
        case 'job_note_reorder':
            $scope=$j??production_note_scope($p);
            $order=note_scope_call($scope,'notes_reorder',$_POST['note_order']??[],$_POST['previous_order']??[]);
            if(async_upload_request())json_response(['ok'=>true,'order'=>$order,'message'=>'Reihenfolge gespeichert.']);
            break;
        case 'job_note_save':
        case 'job_note_delete':
            $scope=$j??production_note_scope($p);
            $id=(int)($_POST['note_id']??0);
            if($action==='job_note_save'){
                $title=text_input('note_title',120);$body=text_input('note_body',200000,true);$color=isset($_POST['note_color'])?text_input('note_color',20):null;
                $id=(!$id&&isset($_POST['note_create_key']))?create_scoped_note($scope,text_input('note_create_key',32,true),$title,$body,$color):note_scope_call($scope,'note_save',$id,$title,$body,(int)($_POST['revision']??0),$color);
            }
            else note_scope_call($scope,'note_delete',$id,(int)($_POST['revision']??0));
            if(async_upload_request())job_note_response($scope,$user,$id,$action==='job_note_delete');
            break;
        case 'material_save':
            if (!$j) fail(404, 'Unterjob fehlt.');
            $quantity = str_replace(',', '.', text_input('quantity', 16, true));
            if (!preg_match('/^\d{1,9}(\.\d{1,3})?$/D', $quantity) || (float)$quantity <= 0) throw new InvalidArgumentException('Bitte eine positive Menge mit höchstens drei Nachkommastellen eingeben.');
            $values = [text_input('name', 200, true), $quantity, text_input('unit', 30, true), text_input('note', 500)];
            $materialId = (int)($_POST['material_id'] ?? 0);
            if ($materialId && !one('SELECT id FROM materials WHERE id = ? AND job_id = ?', [$materialId, $j['id']])) fail(404, 'Materialposition gehört nicht zu diesem Unterjob.');
            if ($materialId) { $values[] = $materialId; $values[] = $j['id']; query('UPDATE materials SET name = ?, quantity = ?, unit = ?, note = ? WHERE id = ? AND job_id = ?', $values); }
            else { array_unshift($values, $j['id']); query('INSERT INTO materials (job_id, name, quantity, unit, note) VALUES (?, ?, ?, ?, ?)', $values); $materialId = (int)db()->lastInsertId(); }
            if (async_upload_request()) inline_edit_response($action, $p, $j, $user, $materialId);
            break;
        case 'material_delete':
            if (!$j) fail(404, 'Unterjob fehlt.');
            $materialId = (int)($_POST['material_id'] ?? 0);
            if (!one('SELECT id FROM materials WHERE id = ? AND job_id = ?', [$materialId, $j['id']])) fail(404, 'Materialposition gehört nicht zu diesem Unterjob.');
            query('DELETE FROM materials WHERE id = ? AND job_id = ?', [$materialId, $j['id']]);
            if (async_upload_request()) inline_edit_response($action, $p, $j, $user, $materialId);
            break;
        case 'model_preview':
            $d = one('SELECT * FROM documents WHERE id = ? AND production_id = ?', [(int)($_POST['document_id'] ?? 0), $p['id']]);
            if (!$d || (int)($d['job_id'] ?? 0) !== (int)($j['id'] ?? 0)) fail(404, 'Dokument gehört nicht zu diesem Bereich.');
            with_file_reference_lock(fn() => save_model_preview($d, (int)($_POST['preview_id'] ?? 0)));
            if (async_upload_request()) document_change_response($p, $j, $user, [(int)$d['id']], [], '3D-Vorschau zugeordnet.');
            break;
        case 'document_update':
            $id = (int)($_POST['document_id'] ?? 0);
            $d = one('SELECT * FROM documents WHERE id = ? AND production_id = ?', [$id, $p['id']]);
            if (!$d || (int)($d['job_id'] ?? 0) !== (int)($j['id'] ?? 0)) fail(404, 'Dokument gehört nicht zu diesem Bereich.');
            query('UPDATE documents SET title = ?, category = ? WHERE id = ?', [text_input('title', 200, true), choice('category', CATEGORIES), $id]); break;
        case 'upload':
            $ids = upload_document($p, $j, $user);
            if (async_upload_request()) document_change_response($p, $j, $user, $ids, [], count($ids) === 1 ? 'Datei gespeichert.' : count($ids) . ' Dateien gespeichert.');
            break;
        case 'document_delete':
        case 'version_delete':
            $id = (int)($_POST['document_id'] ?? 0);
            $deleted = delete_document_upload($p, $j, $id, $action === 'version_delete' ? (int)($_POST['version_id'] ?? 0) : null);
            $message = $deleted['removed'] ? 'Dokument mit seinen Dateiversionen gelöscht.' : 'Dateiversion gelöscht.';
            if (!$deleted['cleaned']) $message .= ' Einzelne gespeicherte Dateien konnten noch nicht bereinigt werden.';
            if (async_upload_request()) document_change_response($p, $j, $user, $deleted['removed'] ? [] : [$id], $deleted['removed'] ? [$id] : [], $message);
            flash($message); redirect($destination);
        case 'access_add':
            require_admin($user); $uid = (int)($_POST['user_id'] ?? 0);
            if (!one("SELECT id FROM users WHERE id = ? AND role = 'freelancer' AND active = 1", [$uid])) throw new InvalidArgumentException('Bitte einen aktiven Freelancer auswählen.');
            query('INSERT IGNORE INTO production_access (production_id, user_id) VALUES (?, ?)', [$p['id'], $uid]); break;
        case 'access_remove': require_admin($user); query('DELETE FROM production_access WHERE production_id = ? AND user_id = ?', [$p['id'], (int)($_POST['user_id'] ?? 0)]); break;
        default: throw new InvalidArgumentException('Unbekannte Aktion.');
    }
    flash('Änderungen gespeichert.'); redirect($destination);
}

function document_change_response(array $p, ?array $j, array $user, array $ids, array $removed, string $message): never {
    $cards = [];
    foreach ($ids as $id) $cards[] = ['id' => $id, 'html' => document_card_html(one('SELECT * FROM documents WHERE id = ?', [$id]), $user)];
    $params = $j ? [$p['id'], $j['id']] : [$p['id']];
    $count = (int)one('SELECT COUNT(*) n FROM documents WHERE production_id = ? AND ' . ($j ? 'job_id = ?' : 'job_id IS NULL'), $params)['n'];
    json_response(['ok' => true, 'message' => $message, 'documents' => $cards, 'removed' => $removed, 'count' => $count]);
}

function job_creation_response(array $p, string $message): never {
    $jobs = all('SELECT * FROM jobs WHERE production_id = ? ORDER BY id', [$p['id']]);
    ob_start(); render_job_rows($p, $jobs); $rows = ob_get_clean();
    ob_start(); render_job_tabs($p, $jobs); $tabs = ob_get_clean();
    json_response(['ok' => true, 'message' => $message, 'count' => count($jobs), 'rows' => $rows, 'tabs' => $tabs,
        'used_templates' => array_map('strval', array_keys(used_job_templates($jobs, active_job_templates())))]);
}

function edit_fragment(string $target, callable $render): array {
    ob_start();
    try { $render(); return ['target' => $target, 'html' => ob_get_clean()]; }
    catch (Throwable $e) { ob_end_clean(); throw $e; }
}
function inline_edit_response(string $action, array $p, ?array $j, array $user, ?int $materialId = null): never {
    $p = production((int)$p['id'], $user);
    $j = $j ? job((int)$j['id'], (int)$p['id']) : null;
    $patches = []; $fields = []; $material = null;
    if ($action === 'production_update') {
        $fields['status'] = $p['status'];
        $patches[] = edit_fragment('production-heading', fn() => render_production_heading($p));
        $patches[] = edit_fragment('production-summary', fn() => render_production_summary($p));
        $patches[] = edit_fragment('production-suggestions', fn() => render_production_suggestions());
        $patches[] = edit_fragment('production-archive', fn() => render_production_archive($p));
        $patches[] = edit_fragment('scope-delete', fn() => render_scope_delete($p, null));
    } elseif ($action === 'job_update') {
        $jobs = all('SELECT * FROM jobs WHERE production_id = ? ORDER BY id', [$p['id']]);
        $patches[] = edit_fragment('job-heading', fn() => render_job_heading($j));
        if(array_key_exists('notes',$_POST)||array_key_exists('rider',$_POST))$patches[] = edit_fragment('job-summary', fn() => render_job_summary($j,$user));
        $patches[] = edit_fragment('job-tabs', fn() => render_job_tabs($p, $jobs, $j));
        $patches[] = edit_fragment('scope-delete', fn() => render_scope_delete($p, $j));
        $fields['title'] = $j['title'];
    } else {
        $row = null;
        if ($action === 'material_save') {
            $m = one('SELECT * FROM materials WHERE id = ? AND job_id = ?', [$materialId, $j['id']]);
            if (!$m) fail(404, 'Materialposition nicht mehr vorhanden.');
            $row = edit_fragment('material', fn() => render_material_row($p, $j, $m, true))['html'];
        }
        $material = ['id' => $materialId, 'row' => $row, 'count' => (int)one('SELECT COUNT(*) n FROM materials WHERE job_id = ?', [$j['id']])['n']];
    }
    json_response(['ok' => true, 'message' => $action === 'material_delete' ? 'Materialposition entfernt.' : 'Änderungen gespeichert.',
        'patches' => $patches, 'fields' => $fields, 'material' => $material]);
}

function job_note_response(array $j,array $user,int $id,bool $deleted): never {
    $html=null;$note=null;
    if(!$deleted){$row=note_scope_call($j,'note_find',$id);$note=['id'=>(int)$row['id'],'title'=>$row['title'],'body'=>$row['body'],'revision'=>(int)$row['revision']];ob_start();render_job_note($row,$j,$user);$html=ob_get_clean();}
    json_response(['ok'=>true,'id'=>$id,'html'=>$html,'note'=>$note,'count'=>count(note_scope_call($j,'notes')),'message'=>$deleted?'Notizzettel gelöscht.':'Notizzettel gespeichert.']);
}
