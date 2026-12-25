<?php
declare(strict_types=1);
// Default: isolated temporary SQLite database, never an instance configuration.
// Optional MariaDB: TEST_MYSQL_DSN must name a disposable *_test database.
$testDirectory = sys_get_temp_dir() . '/production-cloud-test-' . bin2hex(random_bytes(6));
mkdir($testDirectory, 0700, true);
$dsn = getenv('TEST_MYSQL_DSN') ?: 'sqlite:' . $testDirectory . '/test.sqlite';
$mysql = str_starts_with($dsn, 'mysql:');
if ($mysql && !preg_match('/dbname=[a-zA-Z0-9_]*_test(?:;|$)/', $dsn)) throw new RuntimeException('MariaDB test database name must end in _test.');
$testConfig = ['database' => ['dsn' => $dsn, 'user' => getenv('TEST_MYSQL_USER') ?: '', 'password' => getenv('TEST_MYSQL_PASSWORD') ?: ''], 'storage' => $testDirectory, 'base_path' => '', 'secure_cookies' => false, 'max_upload_bytes' => 104857600];
file_put_contents($testDirectory . '/config.php', '<?php return ' . var_export($testConfig, true) . ';');
define('PRODUCTION_CLOUD_CONFIG', $testDirectory . '/config.php');
require dirname(__DIR__) . '/app/core.php';
require dirname(__DIR__) . '/app/actions.php';
require dirname(__DIR__) . '/app/views.php';
$count = 0;
function verify(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException('FAIL: ' . $label); $count++; echo 'PASS: ' . $label . "\n"; }
function denied(callable $fn, int $code, string $label): void { try { $fn(); } catch (DomainException $e) { verify($e->getCode() === $code, $label); return; } verify(false, $label); }
try {
    if ($mysql && all('SHOW TABLES')) throw new RuntimeException('Test database must be empty. Nothing has been changed.');
    $schema = dirname(__DIR__) . ($mysql ? '/database/schema.sql' : '/tests/schema.sqlite.sql');
    foreach (explode(';', file_get_contents($schema)) as $sql) if (trim($sql)) db()->exec($sql);
    setting_write('upsert_fixture', 'before');
    setting_write('upsert_fixture', 'after');
    verify(all('SELECT setting_value FROM settings WHERE setting_key = ?', ['upsert_fixture']) === [['setting_value' => 'after']], 'Setting upsert updates the existing row without duplication');
    query('DELETE FROM settings WHERE setting_key = ?', ['upsert_fixture']);
    foreach ([['Alex Admin', 'admin'], ['Mila Team', 'member'], ['Finn Freelance', 'freelancer'], ['No Access', 'freelancer']] as $i => $u) query('INSERT INTO users (name, email, password_hash, role, must_change_password) VALUES (?, ?, ?, ?, 0)', [$u[0], 'user' . $i . '@example.invalid', password_hash('test-password-only', PASSWORD_DEFAULT), $u[1]]);
    $admin = one('SELECT * FROM users WHERE id = 1'); $member = one('SELECT * FROM users WHERE id = 2'); $freelancer = one('SELECT * FROM users WHERE id = 3'); $outsider = one('SELECT * FROM users WHERE id = 4');
    query('INSERT INTO productions (title, customer, location, contact, start_date, end_date, status, notes, rider, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)', ['Weihnachtsmarkt 2026', 'Stadt', 'Marktplatz', 'Kontakt', '2026-12-01', '2026-12-24', 'archived', 'Aufbauplan', 'CEE 32 A', 1]);
    $p = production(1, $admin);
    ob_start(); production_fields($p); $suggestionsHtml = ob_get_clean();
    verify(str_contains($suggestionsHtml, 'data-history-field="customer"') && str_contains($suggestionsHtml, 'data-history-field="contact"') && str_contains($suggestionsHtml, '<option value="Stadt">') && str_contains($suggestionsHtml, 'data-customer="Stadt" value="Kontakt"'), 'Customer and contact fields suggest existing archived production values');
    query('UPDATE productions SET customer = ?, contact = ? WHERE id = 1', ['  Example & Partners  ', '<Alex "Contact">']);
    ob_start(); render_production_suggestions(); $suggestionsHtml = ob_get_clean();
    verify(str_contains($suggestionsHtml, 'value="Example &amp; Partners"') && str_contains($suggestionsHtml, '&lt;Alex &quot;Contact&quot;&gt;') && !str_contains($suggestionsHtml, '<Alex'), 'Saved suggestions trim whitespace and safely escape customer and contact names');
    query('UPDATE productions SET customer = ?, contact = ? WHERE id = 1', ['', '   ']);
    ob_start(); render_production_suggestions(); $suggestionsHtml = ob_get_clean();
    verify(!str_contains($suggestionsHtml, '<option'), 'Blank customer and contact values do not create empty suggestions');
    query('UPDATE productions SET customer = ?, contact = ? WHERE id = 1', [$p['customer'], $p['contact']]);

    verify(production(1, $member)['title'] === 'Weihnachtsmarkt 2026', 'Member can access production');
    denied(fn() => production(1, $freelancer), 403, 'Freelancer denied before grant');
    query('INSERT INTO production_access (production_id, user_id) VALUES (1, 3)');
    verify(production(1, $freelancer)['id'] == 1, 'Granted freelancer can read archive');
    // Both the selector and existing grants must use the public portal label.
    $ssoEmail = 'portal-test-account@sso.invalid';
    query('UPDATE users SET email = ? WHERE id = 3', [$ssoEmail]);
    setting_write('portal_user_3', '{}');
    setting_write('portal_username_3', 'finn.portal');
    ob_start(); render_access($p); $accessHtml = ob_get_clean();
    verify(substr_count($accessHtml, 'finn.portal') === 2 && !str_contains($accessHtml, $ssoEmail), 'Portal username replaces internal email in freelancer selector and grants');
    query('DELETE FROM settings WHERE setting_key = ?', ['portal_username_3']);
    ob_start(); render_access($p); $accessHtml = ob_get_clean();
    verify(str_contains($accessHtml, 'Finn Freelance') && str_contains($accessHtml, 'Portal-Konto') && !str_contains($accessHtml, $ssoEmail), 'Portal account without username keeps its display name and hides internal email');
    query('DELETE FROM settings WHERE setting_key = ?', ['portal_user_3']);
    query('UPDATE users SET email = ? WHERE id = 3', [$freelancer['email']]);
    ob_start(); render_access($p); $accessHtml = ob_get_clean();
    verify(str_contains($accessHtml, $freelancer['email']), 'Local freelancer email remains available in access management');

    denied(fn() => production(1, $outsider), 403, 'Other freelancer denied direct access');
    denied(fn() => require_editor($freelancer), 403, 'Freelancer cannot write');
    denied(fn() => require_admin($member), 403, 'Member cannot administer');
    foreach (['Dach', 'Beschallung', 'Licht'] as $name) query('INSERT INTO jobs (production_id, title, discipline, notes, rider) VALUES (1, ?, ?, ?, ?)', [$name, 'general', 'Jobnotiz', 'Ridertext']);
    query('INSERT INTO materials (job_id, name, quantity, unit, note) VALUES (1, ?, ?, ?, ?)', ['Traverse 2 m', 12.5, 'm', 'schwarz']);
    query('INSERT INTO productions (title, notes, rider, created_by) VALUES (?, ?, ?, 1)', ['Fremde Produktion', '', '']);
    denied(fn() => job(1, 2), 404, 'Cross-production job rejected');
    $key = str_repeat('a', 64); file_put_contents(storage_path($key), 'original');
    query('INSERT INTO documents (production_id, job_id, title, category) VALUES (1, 1, ?, ?)', ['Dachplan', 'drawing']);
    foreach ([1, 2] as $v) query('INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) VALUES (1, ?, ?, ?, ?, ?, ?, ?, 1)', [$v, 'dach.vwx', $key, 'application/octet-stream', 8, hash('sha256', 'original'), 'Version ' . $v]);
    query('INSERT INTO documents (production_id, job_id, title, category) VALUES (1, NULL, ?, ?)', ['Frequenzliste', 'frequency']);
    query('INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) VALUES (2, 1, ?, ?, ?, 8, ?, ?, 1)', ['koordination.zip', $key, 'application/zip', hash('sha256', 'original'), 'Koordination']);
    $_POST = ['title' => 'Weihnachtsmarkt 2027', 'start_date' => '2027-12-01', 'end_date' => '2027-12-24', 'include_files' => 'on'];
    $new = duplicate_production($p, $admin); $copy = production($new, $admin);
    verify($copy['status'] === 'planning' && $copy['start_date'] === '2027-12-01', 'Duplicate starts planning with new dates');
    verify($copy['rider'] === 'CEE 32 A', 'Production rider copied');
    verify((int)one('SELECT COUNT(*) n FROM jobs WHERE production_id = ?', [$new])['n'] === 3, 'All three jobs copied');
    $copiedJob = one('SELECT * FROM jobs WHERE production_id = ? ORDER BY id LIMIT 1', [$new]);
    verify($copiedJob['rider'] === 'Ridertext', 'Job rider copied');
    verify((float)one('SELECT * FROM materials WHERE job_id = ?', [$copiedJob['id']])['quantity'] === 12.5, 'Material quantity copied');
    verify((int)one('SELECT COUNT(*) n FROM documents WHERE production_id = ?', [$new])['n'] === 2, 'Job and production documents copied');
    $copiedDocument = one('SELECT * FROM documents WHERE production_id = ? AND job_id IS NOT NULL', [$new]);
    $copiedVersion = one('SELECT * FROM file_versions WHERE document_id = ?', [$copiedDocument['id']]);
    verify($copiedVersion['version'] == 1 && $copiedVersion['note'] === 'Aus Vorlage übernommen', 'Only latest file becomes first version of copy');
    verify($copiedVersion['storage_key'] === $key && is_file(storage_path($key)), 'Immutable file blob preserved');
    verify((int)one('SELECT COUNT(*) n FROM file_versions WHERE document_id = 1')['n'] === 2, 'Original retains complete version history');
    denied(fn() => production($new, $freelancer), 403, 'Freelancer grants are not copied');
    unset($_POST['include_files']); $_POST['title'] = 'Vorlage ohne Dateien'; $without = duplicate_production($p, $admin);
    verify((int)one('SELECT COUNT(*) n FROM documents WHERE production_id = ?', [$without])['n'] === 0, 'Duplication without files works');
    query('DELETE FROM production_access WHERE production_id = 1 AND user_id = 3');
    denied(fn() => production(1, $freelancer), 403, 'Revocation takes effect immediately');
    $_SESSION = ['csrf' => 'test-token']; $_GET = [];
    ob_start(); render_dashboard($freelancer); $html = ob_get_clean();
    verify(!str_contains($html, 'Weihnachtsmarkt 2026') && !str_contains($html, 'Fremde Produktion'), 'Freelancer overview does not leak titles');
    $_GET = ['q' => '%']; ob_start(); render_dashboard($admin); $html = ob_get_clean();
    verify(str_contains($html, 'Keine passenden Produktionen'), 'Search treats percent as literal');
    $_GET = ['id' => 1, 'job' => 1]; ob_start(); render_production($admin); $html = ob_get_clean();
    verify(str_contains($html, 'Traverse 2 m') && str_contains($html, 'dach.vwx'), 'Job renders material list and versioned files');
    verify(str_contains($html, 'data-compact-upload') && str_contains($html, 'class="form-control upload-drop-input"') && !str_contains($html, '<details class="upload-box') && !str_contains($html, 'Dokumentname (optional, für eine Datei)'), 'Common upload area is a directly accessible compact file drop and picker');
    verify(!str_contains($html, 'Rider-PDF hinzufügen') && !str_contains($html, 'rider-upload-hint') && str_contains($html, 'data-category-labels'), 'Riders use ordinary document category without a separate upload slot');
    $_GET['upload'] = 'rider'; ob_start(); render_production($admin); $legacyUploadHtml = ob_get_clean();
    verify(!str_contains($legacyUploadHtml, 'accept="application/pdf,.pdf"') && str_contains($legacyUploadHtml, 'name="category" value="auto"'), 'Legacy rider URLs keep shared upload unrestricted and automatic');
    $_GET = []; ob_start(); render_settings(); $html = ob_get_clean(); verify(str_contains($html, 'Production Cloud'), 'Neutral instance defaults render');
    verify((bool)preg_match('~^/assets/app\.css\?v=[a-f0-9]{12}$~', asset('app.css')), 'Stylesheet URLs change with asset content to prevent stale update caches');
    verify(settings()['app_name'] === 'Production Cloud' && settings()['company_name'] === '', 'WebApp name has an independent default and company starts empty');
    foreach (['company_name' => 'Bestehende Veranstaltungstechnik', 'accent' => '#8844ff', 'logo' => $key, 'custom_integration' => 'keep-this-value'] as $settingKey => $value) query('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)', [$settingKey, $value]);
    verify(settings()['app_name'] === 'Production Cloud' && settings()['company_name'] === 'Bestehende Veranstaltungstechnik', 'Existing company name survives update without app_name setting');
    verify(settings()['header_color'] === '#8844ff', 'Existing installation inherits its saved accent as header color');
    query('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)', ['header_color', '#213d4c']);
    verify(settings()['accent'] === '#8844ff' && settings()['header_color'] === '#213d4c', 'Independent header color requires no schema migration');
    ob_start(); render_header($admin, 'settings'); render_settings(); render_footer(); $html = ob_get_clean();
    verify(str_contains($html, 'name="app_name"') && str_contains($html, 'name="company_name"') && str_contains($html, 'Bestehende Veranstaltungstechnik'), 'Settings render separate WebApp and existing company fields');
    verify(user_avatar_key(1) === '', 'Existing accounts need no profile-picture migration');
    query('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?)', ['user_avatar_4', '../../config.local.php']);
    verify(user_avatar_key(4) === '' && !array_key_exists('user_avatar_4', settings()), 'Invalid avatar paths rejected and personal settings kept separate');
    ob_start(); render_account($freelancer); $html = ob_get_clean(); verify(str_contains($html, 'name="avatar"'), 'Freelancer account includes personal image controls');
    ob_start(); render_new(); $placeHtml=ob_get_clean(); verify(str_contains($placeHtml,'data-place-search') && str_contains($placeHtml,'name="location"') && str_contains($placeHtml,'page=place-search'), 'Production form retains original location field with integrated place search');
    ob_start(); render_production_location('Heidgasse 2, 52457 Aldenhoven, Deutschland'); $mapHtml=ob_get_clean(); verify(str_contains($mapHtml,'destination=Heidgasse%202%2C%2052457%20Aldenhoven%2C%20Deutschland') && str_contains($mapHtml,'dir_action=navigate'), 'Saved location links to correctly encoded Google Maps navigation');
    ob_start(); render_production_location(''); $mapHtml=ob_get_clean(); verify(!str_contains($mapHtml,'href=') && str_contains($mapHtml,'Ort noch offen'), 'Missing venues do not create empty Maps links');
    foreach (PORTAL_SERVICE_ICONS as $name => $glyph) verify(str_contains(portal_service_icon($name), 'bi-' . $glyph . '"'), 'Portal service icon retains exact glyph: ' . $name);
    verify(str_contains(portal_service_icon('../../unknown'), 'bi-globe"') && str_contains(header_icon('users'),'bi-person-gear"'), 'Unknown service icon falls back safely without changing header navigation');
    foreach(['pdf','docx','xlsx','xls'] as $format){ob_start();render_read_preview(['id'=>1,'original_name'=>'sample.'.$format,'mime'=>'application/octet-stream'],'Document');$readerHtml=ob_get_clean();verify(str_contains($readerHtml,'data-read-preview="'.$format.'"') && !str_contains($readerHtml,'target="_blank"'),'Protected in-app reading link for '.$format);}
    ob_start();render_job_note(['id'=>999,'title'=>'Test','body'=>'Pinned <note>','revision'=>1],['id'=>1,'production_id'=>1],['role'=>'freelancer']);$noteHtml=ob_get_clean();verify(str_contains($noteHtml,'job-note')&&str_contains($noteHtml,'Pinned &lt;note&gt;')&&!str_contains($noteHtml,'<details'),'Pinned notes are visible and safely escaped');
    foreach(['pdf','docx','xlsx','xls'] as $format){ob_start();render_read_thumbnail(['id'=>1,'original_name'=>'sample.'.$format,'mime'=>'application/octet-stream','size'=>1234],'Preview <name>');$thumb=ob_get_clean();verify(str_contains($thumb,'data-document-thumb')&&str_contains($thumb,'data-read-preview="'.$format.'"')&&str_contains($thumb,'Preview &lt;name&gt;')&&!str_contains($thumb,'target="_blank"'),'Protected local thumbnail link for '.$format);}
    foreach(['snap'=>'wing','snip'=>'wing','scn'=>'m32','dm7f'=>'dm7','CLF'=>'clf','shw'=>'wwb','cws'=>'wwb'] as $extension=>$format){
        $version=['id'=>1,'original_name'=>'sample.'.$extension,'mime'=>'application/octet-stream','size'=>123];
        ob_start();render_read_preview($version,'Show');$preview=ob_get_clean();
        verify(str_contains($preview,'data-read-preview="'.$format.'"')&&str_contains($preview,'Übersicht')&&!str_contains($preview,'target="_blank"'),'Protected in-app show overview for '.$extension);
        ob_start();render_read_thumbnail($version,'Show');$thumbnail=ob_get_clean();
        verify(str_contains($thumbnail,'data-document-thumb')&&str_contains($thumbnail,'data-read-preview="'.$format.'"'),'Local show thumbnail for '.$extension);
    }
    require __DIR__ . '/m32-show.php'; run_m32_show_checks($admin,$outsider,$key);
    require __DIR__ . '/scene-selection.php'; run_scene_selection_checks($admin,$member,$freelancer,$outsider);
    require __DIR__ . '/production-status.php'; run_production_status_checks();
    if ($mysql) { require __DIR__ . '/job-notes.php'; run_job_note_checks($admin); run_production_note_checks($admin); }
    if ($mysql) { require __DIR__ . '/model-preview.php'; run_model_preview_checks($admin, $key); }
    if ($mysql) { require __DIR__ . '/portal-sso.php'; run_portal_account_checks(); }
    if ($mysql) {
        $snapshot = [];
        foreach (all('SHOW TABLES') as $table) { $name = array_values($table)[0]; $snapshot[$name] = all('SELECT * FROM `' . $name . '` ORDER BY 1, 2'); }
        $configHash = hash_file('sha256', PRODUCTION_CLOUD_CONFIG); $blobHash = hash_file('sha256', storage_path($key));
        foreach (explode(';', file_get_contents($schema)) as $sql) if (trim($sql)) db()->exec($sql);
        foreach ($snapshot as $name => $rows) verify(all('SELECT * FROM `' . $name . '` ORDER BY 1, 2') === $rows, 'Existing data preserved when schema is reapplied: ' . $name);
        verify(hash_file('sha256', PRODUCTION_CLOUD_CONFIG) === $configHash && hash_file('sha256', storage_path($key)) === $blobHash, 'Existing configuration and upload bytes remain unchanged');
    }
    if ($mysql && getenv('TEST_HTTP') === '1') { require __DIR__ . '/http.php'; run_http_checks($testDirectory . '/config.php'); }
    if (getenv('TEST_UI_OUTPUT')) { require __DIR__ . '/ui-fixtures.php'; render_ui_fixtures(getenv('TEST_UI_OUTPUT'), $admin, $freelancer); }
    echo "\n$count integration checks passed (" . ($mysql ? 'MariaDB' : 'SQLite portable fixture; MariaDB-specific locking/upserts require separate MariaDB run') . ").\n";
} finally {
    foreach (scandir($testDirectory) as $name) if ($name !== '.' && $name !== '..') unlink($testDirectory . '/' . $name);
    rmdir($testDirectory);
}
