<?php
declare(strict_types=1);
// Included by integration.php while its isolated configuration is alive.
function run_http_checks(string $configPath): void {
    ini_set('memory_limit', '512M'); // The client assembles a real 50 MiB multipart request.
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    if (!$socket) throw new RuntimeException('Cannot reserve HTTP test port: ' . $errstr);
    $address = stream_socket_get_name($socket, false); fclose($socket);
    $base = 'http://' . $address;
    $root = dirname(__DIR__);
    $environment = getenv(); $environment['PRODUCTION_CLOUD_TEST_HTTP_CONFIG'] = $configPath;
    $log = dirname($configPath) . '/http.log';
    $server = proc_open([PHP_BINARY, '-d', 'upload_max_filesize=110M', '-d', 'post_max_size=115M', '-d', 'max_file_uploads=100', '-S', $address, '-t', $root . '/public', $root . '/tests/http-router.php'], [0 => ['pipe', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, $root, $environment);
    if (!is_resource($server)) throw new RuntimeException('HTTP test server did not start.');
    fclose($pipes[0]);
    try {
        $ready = false;
        for ($i = 0; $i < 50; $i++) {
            $probe = @stream_socket_client('tcp://' . $address, $errno, $errstr, .1);
            if ($probe) { fclose($probe); $ready = true; break; }
            usleep(100000);
        }
        if (!$ready) throw new RuntimeException('HTTP test server is not ready.');
        $cookies = [];
        $request = function (string $path, ?array $post = null, ?array $file = null) use ($base, &$cookies): array {
            $headers = ['Cookie: ' . implode('; ', array_map(fn($k, $v) => $k . '=' . $v, array_keys($cookies), $cookies))];
            $body = '';
            if ($post !== null) {
                if ($file !== null) {
                    $boundary = 'ProductionCloudTest' . bin2hex(random_bytes(6));
                    $headers[] = 'Content-Type: multipart/form-data; boundary=' . $boundary;
                    foreach ($post as $key => $value) $body .= "--$boundary\r\nContent-Disposition: form-data; name=\"$key\"\r\n\r\n$value\r\n";
                    $parts = array_is_list($file) ? $file : [$file];
                    foreach ($parts as $part) {
                        $field = $part['field'] ?? (array_is_list($file) ? 'file[]' : 'file');
                        $body .= "--$boundary\r\nContent-Disposition: form-data; name=\"$field\"; filename=\"" . $part['name'] . "\"\r\nContent-Type: application/octet-stream\r\n\r\n" . $part['content'] . "\r\n";
                    }
                    $body .= "--$boundary--\r\n";
                } else { $headers[] = 'Content-Type: application/x-www-form-urlencoded'; $body = http_build_query($post); }
            }
            $context = stream_context_create(['http' => ['method' => $post === null ? 'GET' : 'POST', 'header' => implode("\r\n", $headers), 'content' => $body, 'ignore_errors' => true, 'follow_location' => 0, 'timeout' => 30]]);
            $result = file_get_contents($base . $path, false, $context);
            if ($result === false) throw new RuntimeException('HTTP request failed: ' . $path);
            $responseHeaders = $http_response_header;
            foreach ($responseHeaders as $header) if (preg_match('/^Set-Cookie:\s*([^=]+)=([^;]*)/i', $header, $match)) $cookies[$match[1]] = $match[2];
            preg_match('/HTTP\/\S+ (\d+)/', $responseHeaders[0], $status);
            return ['status' => (int)$status[1], 'body' => $result, 'headers' => $responseHeaders];
        };
        $token = function (string $html): string { if (!preg_match('/name="csrf" value="([a-f0-9]+)"/', $html, $m)) throw new RuntimeException('Missing CSRF token.'); return $m[1]; };
        $r = $request('/index.php'); verify($r['status'] === 200 && str_contains($r['body'], 'Willkommen zurück'), 'HTTP login renders'); $csrf = $token($r['body']);
        $anonymousAvatar = $request('/index.php?page=avatar'); verify($anonymousAvatar['status'] === 401, 'Profile images require authentication');
        $r = $request('/index.php', ['action' => 'login', 'csrf' => 'invalid', 'email' => 'user0@example.invalid', 'password' => 'test-password-only']); verify($r['status'] === 403, 'HTTP login rejects missing CSRF');
        $r = $request('/index.php', ['action' => 'login', 'csrf' => $csrf, 'email' => 'user0@example.invalid', 'password' => 'wrong']); verify($r['status'] === 422, 'HTTP invalid login rejected');
        $r = $request('/index.php', ['action' => 'login', 'csrf' => $csrf, 'email' => 'user0@example.invalid', 'password' => 'test-password-only']); verify($r['status'] === 303, 'HTTP valid login redirects');
        $r = $request('/index.php'); $csrf = $token($r['body']); verify(str_contains($r['body'], 'Produktionen im Blick.'), 'HTTP authenticated dashboard');
        $productionTables = ['users', 'productions', 'jobs', 'materials', 'documents', 'file_versions', 'production_access']; $beforeBranding = [];
        foreach ($productionTables as $table) $beforeBranding[$table] = all('SELECT * FROM ' . $table . ' ORDER BY 1, 2');
        $configHash = hash_file('sha256', $configPath);
        $oldLogo = settings()['logo'];
        // A genuine RGBA PNG: wider than 4096 pixels and larger than 2 MiB.
        $chunk = fn(string $type, string $data): string => pack('N', strlen($data)) . $type . $data . pack('N', crc32($type . $data));
        $scanlines = ''; for ($row = 0; $row < 128; $row++) $scanlines .= "\0" . random_bytes(5000 * 4);
        $png = "\x89PNG\r\n\x1a\n" . $chunk('IHDR', pack('NNCCCCC', 5000, 128, 8, 6, 0, 0, 0)) . $chunk('IDAT', gzcompress($scanlines)) . $chunk('IEND', '');
        verify(strlen($png) > 2 * 1024 * 1024, 'Logo regression fixture exceeds previous 2 MiB limit');
        $branding = ['action' => 'settings', 'csrf' => $csrf, 'app_name' => 'Tour Workspace', 'company_name' => 'Test Veranstaltungstechnik', 'accent' => '#334455'];
        $r = $request('/index.php?page=settings', $branding, ['field' => 'logo', 'name' => 'firma.png', 'content' => $png]);
        verify($r['status'] === 303, 'Large PNG logo with width over 4096 pixels is accepted');
        $brand = settings(); verify($brand['app_name'] === 'Tour Workspace' && $brand['company_name'] === 'Test Veranstaltungstechnik', 'WebApp and company names saved independently');
        verify(hash_file('sha256', storage_path($brand['logo'])) === hash('sha256', $png), 'Large PNG logo is stored without conversion or loss');
        verify(is_file(storage_path($oldLogo)), 'Previous logo blob is retained');
        $r = $request('/index.php?page=logo'); verify($r['status'] === 200 && $r['body'] === $png, 'Large logo can be retrieved byte-for-byte');
        $r = $request('/index.php?page=settings'); verify(str_contains($r['body'], '<title>Tour Workspace · Test Veranstaltungstechnik</title>'), 'Workspace title renders both independent names');
        $beforeInvalid = all('SELECT * FROM settings ORDER BY setting_key');
        $r = $request('/index.php?page=settings', array_replace($branding, ['app_name' => 'Should not save']), ['field' => 'logo', 'name' => 'invalid.png', 'content' => '<html>not an image</html>']);
        verify($r['status'] === 422 && all('SELECT * FROM settings ORDER BY setting_key') === $beforeInvalid, 'Invalid logo cannot partially overwrite branding');
        unset($branding['app_name']); $branding['company_name'] = 'Neue Firma';
        $r = $request('/index.php?page=settings', $branding); verify($r['status'] === 303 && settings()['app_name'] === 'Tour Workspace' && settings()['company_name'] === 'Neue Firma', 'Settings form opened before update preserves new WebApp name');
        verify(settings()['logo'] === $brand['logo'] && settings()['custom_integration'] === 'keep-this-value', 'Settings save retains logo and unrelated instance settings');
        foreach ($beforeBranding as $table => $rows) verify(all('SELECT * FROM ' . $table . ' ORDER BY 1, 2') === $rows, 'Branding update preserves existing records: ' . $table);
        verify(hash_file('sha256', $configPath) === $configHash, 'Branding update retains private instance configuration');
        $r = $request('/index.php?page=account'); verify(str_contains($r['body'], 'Dein Profilbild') && str_contains($r['body'], 'name="avatar"'), 'Own account offers profile image upload');
        $r = $request('/index.php?page=account', ['action' => 'avatar_upload', 'csrf' => $csrf, 'user_id' => 3], ['field' => 'avatar', 'name' => 'admin.png', 'content' => $png]);
        verify($r['status'] === 303 && user_avatar_key(1) !== '' && user_avatar_key(3) === '', 'Profile upload binds to signed-in user and ignores forged target ID');
        $adminAvatar = user_avatar_key(1);
        $r = $request('/index.php?page=avatar'); verify($r['status'] === 200 && $r['body'] === $png, 'Own profile image streams original PNG bytes');
        $r = $request('/index.php?page=avatar&user_id=3'); verify($r['status'] === 403, 'Profile image endpoint cannot read another account');
        $r = $request('/index.php?page=account', ['action' => 'avatar_upload', 'csrf' => $csrf], ['field' => 'avatar', 'name' => 'invalid.png', 'content' => '<html>invalid image</html>']);
        verify($r['status'] === 422 && user_avatar_key(1) === $adminAvatar, 'Invalid profile image preserves existing picture');
        $r = $request('/index.php?page=account'); verify(str_contains($r['body'], 'page=avatar') && str_contains($r['body'], 'avatar-large'), 'Profile image is rendered in account and navigation');
        verify(!array_key_exists('user_avatar_1', settings()), 'Personal avatar metadata is excluded from instance settings');
        foreach ($beforeBranding as $table => $rows) verify(all('SELECT * FROM ' . $table . ' ORDER BY 1, 2') === $rows, 'Profile upload preserves existing records: ' . $table);
        $existingJobs = all('SELECT * FROM jobs WHERE production_id = 1 ORDER BY id');
        $templates = ['action' => 'job_templates', 'csrf' => $csrf, 'template_id' => ['audio', 'lighting', 'rigging', ''], 'template_name' => ['Beschallung', 'Licht', 'Rigging', 'Streaming'], 'template_discipline' => ['audio', 'lighting', 'roof', 'video']];
        $r = $request('/index.php?page=settings', $templates); verify($r['status'] === 303 && count(job_templates()) === 4, 'Admin can configure quick job templates');
        $r = $request('/index.php?page=production&id=1', ['action' => 'job_create', 'csrf' => $csrf, 'production_id' => 1, 'template_id' => 'audio']);
        $quickJob = one("SELECT * FROM jobs WHERE production_id = 1 AND discipline = 'audio' ORDER BY id DESC LIMIT 1");
        verify($r['status'] === 303 && $quickJob['title'] === 'Beschallung' && $quickJob['rider'] === '', 'Quick selection creates named discipline without mandatory custom name or rider text');
        $r = $request('/index.php?page=production&id=1', ['action' => 'job_create', 'csrf' => $csrf, 'production_id' => 1, 'template_id' => 'rigging', 'title' => 'Bühne A']);
        verify($r['status'] === 303 && one('SELECT * FROM jobs ORDER BY id DESC LIMIT 1')['title'] === 'Bühne A', 'Quick job template accepts optional custom name');
        $templates['template_id'] = array_column(job_templates(), 'id'); $templates['template_name'][0] = 'PA';
        $r = $request('/index.php?page=settings', $templates); verify($r['status'] === 303 && job((int)$quickJob['id'], 1)['title'] === 'Beschallung', 'Editing templates leaves existing jobs unchanged');
        foreach ($existingJobs as $oldJob) verify(job((int)$oldJob['id'], 1) === $oldJob, 'Original job preserved: ' . $oldJob['title']);
        $jobsBeforeDisciplines = all('SELECT * FROM jobs ORDER BY id');
        $records = discipline_records();
        $disciplineForm = ['action' => 'disciplines', 'csrf' => $csrf, 'discipline_id' => array_column($records, 'id'), 'discipline_name' => array_column($records, 'name'), 'discipline_active' => array_column($records, 'id')];
        $audioIndex = array_search('audio', $disciplineForm['discipline_id'], true); $disciplineForm['discipline_name'][$audioIndex] = 'Tontechnik';
        $disciplineForm['discipline_id'][] = ''; $disciplineForm['discipline_name'][] = 'Streaming';
        $r = $request('/index.php?page=settings', $disciplineForm); verify($r['status'] === 303 && discipline_label('audio') === 'Tontechnik', 'Admin can rename actual disciplines');
        verify(all('SELECT * FROM jobs ORDER BY id') === $jobsBeforeDisciplines, 'Discipline rename does not rewrite job names or assignments');
        $records = discipline_records(); $customDiscipline = $records[array_key_last($records)];
        verify($customDiscipline['name'] === 'Streaming' && isset(disciplines()[$customDiscipline['id']]), 'Custom discipline is available in all job selectors');
        $r = $request('/index.php?page=production&id=1', ['action' => 'job_create', 'csrf' => $csrf, 'production_id' => 1, 'discipline' => $customDiscipline['id']]);
        $customJob = one('SELECT * FROM jobs ORDER BY id DESC LIMIT 1'); verify($r['status'] === 303 && $customJob['title'] === 'Streaming' && $customJob['discipline'] === $customDiscipline['id'], 'Job can use newly created custom discipline');
        $customTemplates = job_templates();
        $customTemplateForm = ['action' => 'job_templates', 'csrf' => $csrf, 'template_id' => array_column($customTemplates, 'id'), 'template_name' => array_column($customTemplates, 'name'), 'template_discipline' => array_column($customTemplates, 'discipline')];
        $customTemplateForm['template_id'][] = ''; $customTemplateForm['template_name'][] = 'Streaming Crew'; $customTemplateForm['template_discipline'][] = $customDiscipline['id'];
        $r = $request('/index.php?page=settings', $customTemplateForm); verify($r['status'] === 303 && in_array($customDiscipline['id'], array_column(job_templates(), 'discipline'), true), 'Quick template can reference a custom discipline');
        $disciplineForm['discipline_id'] = array_column($records, 'id'); $disciplineForm['discipline_name'] = array_column($records, 'name');
        $disciplineForm['discipline_active'] = array_values(array_diff($disciplineForm['discipline_id'], [$customDiscipline['id']]));
        $r = $request('/index.php?page=settings', $disciplineForm);
        verify($r['status'] === 303 && !isset(disciplines()[$customDiscipline['id']]) && isset(disciplines(true)[$customDiscipline['id']]), 'Disabling discipline removes it from new selections but preserves history');
        verify(!in_array($customDiscipline['id'], array_column(active_job_templates(), 'discipline'), true) && in_array($customDiscipline['id'], array_column(job_templates(), 'discipline'), true), 'Inactive discipline hides its quick template without deleting it');
        $r = $request('/index.php?page=production&id=1', ['action' => 'job_create', 'csrf' => $csrf, 'production_id' => 1, 'discipline' => $customDiscipline['id']]); verify($r['status'] === 422, 'New jobs cannot select disabled discipline');
        $r = $request('/index.php?page=production&id=1&job=' . $customJob['id'], ['action' => 'job_update', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => $customJob['id'], 'title' => $customJob['title'], 'discipline' => $customDiscipline['id'], 'notes' => 'Weiterhin bearbeitbar']);
        verify($r['status'] === 303 && job((int)$customJob['id'], 1)['discipline'] === $customDiscipline['id'], 'Existing jobs remain editable with their inactive discipline');
        $r = $request('/index.php?page=production&id=1&job=' . $customJob['id']); verify($r['status'] === 200 && str_contains($r['body'], 'Streaming (inaktiv)'), 'Inactive custom discipline is still rendered correctly');
        $disciplineForm['discipline_active'] = $disciplineForm['discipline_id'];
        $r = $request('/index.php?page=settings', $disciplineForm); verify($r['status'] === 303 && in_array($customDiscipline['id'], array_column(active_job_templates(), 'discipline'), true), 'Reactivating discipline restores its quick templates');
        $productionBefore = production(1, one('SELECT * FROM users WHERE id = 1'));
        $update = array_intersect_key($productionBefore, array_flip(['title', 'customer', 'location', 'contact', 'start_date', 'end_date', 'status', 'notes']));
        $r = $request('/index.php?page=production&id=1', $update + ['action' => 'production_update', 'csrf' => $csrf, 'production_id' => 1]);
        verify($r['status'] === 303 && one('SELECT rider FROM productions WHERE id = 1')['rider'] === $productionBefore['rider'], 'Production edits without rider field retain historical technical notes');
        $oldJob = job(1, 1);
        $r = $request('/index.php?page=production&id=1&job=1', ['action' => 'job_update', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => 1, 'title' => $oldJob['title'], 'discipline' => $oldJob['discipline'], 'notes' => $oldJob['notes']]);
        verify($r['status'] === 303 && job(1, 1)['rider'] === $oldJob['rider'], 'Job edits retain historical rider text as notes');
        $batch = ['action' => 'upload', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => 1, 'category' => 'auto'];
        $pdf = "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF";
        $parts = [['name' => 'Band_Technical_Rider.pdf', 'content' => $pdf], ['name' => 'Aufbau.vwx', 'content' => 'vectorworks-original']];
        $r = $request('/index.php?page=production&id=1&job=1', $batch, $parts); verify($r['status'] === 303, 'Multipart batch upload accepts multiple files');
        $rider = one("SELECT * FROM documents WHERE title = 'Band_Technical_Rider.pdf'");
        $drawing = one("SELECT * FROM documents WHERE title = 'Aufbau.vwx'");
        verify($rider['category'] === 'rider' && $drawing['category'] === 'drawing', 'Each batch file gets its own automatically inferred category and filename');
        $riderVersion = one('SELECT * FROM file_versions WHERE document_id = ?', [$rider['id']]);
        $r = $request('/index.php?page=download&version=' . $riderVersion['id']); verify($r['body'] === $pdf, 'Artist PDF remains an unchanged original document');
        $r = $request('/index.php?page=production&id=1&job=1', ['action' => 'document_update', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => 1, 'document_id' => $rider['id'], 'title' => 'Künstlerdokument', 'category' => 'other']);
        verify($r['status'] === 303 && one('SELECT category FROM documents WHERE id = ?', [$rider['id']])['category'] === 'other', 'Document category can be changed after upload');
        $r = $request('/index.php?page=production&id=1&job=1', $batch + ['document_id' => $rider['id']], ['name' => 'New_Rider.pdf', 'content' => $pdf . 'updated']);
        verify($r['status'] === 303 && one('SELECT category FROM documents WHERE id = ?', [$rider['id']])['category'] === 'other' && (int)one('SELECT COUNT(*) n FROM file_versions WHERE document_id = ?', [$rider['id']])['n'] === 2, 'New version retains manually corrected category and previous PDF');
        $r = $request('/index.php?page=production&id=1&job=2', ['action' => 'document_update', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => 2, 'document_id' => $rider['id'], 'title' => 'Wrong job', 'category' => 'rider']); verify($r['status'] === 404, 'Document edits cannot cross job boundaries');
        $beforeBatch = (int)one('SELECT COUNT(*) n FROM documents')['n'];
        $r = $request('/index.php?page=production&id=1&job=1', $batch, [['name' => 'good.pdf', 'content' => $pdf], ['name' => 'empty.pdf', 'content' => '']]);
        verify($r['status'] === 422 && (int)one('SELECT COUNT(*) n FROM documents')['n'] === $beforeBatch, 'Invalid batch file leaves no partial document records');
        $r = $request('/index.php?page=production&id=1&job=1', $batch + ['document_id' => $rider['id']], $parts); verify($r['status'] === 422, 'Version upload refuses multiple files');
        $r = $request('/index.php?page=production&id=1&job=1', $batch, array_fill(0, 21, ['name' => 'many.pdf', 'content' => $pdf])); verify($r['status'] === 422 && (int)one('SELECT COUNT(*) n FROM documents')['n'] === $beforeBatch, 'Server rejects oversized file batches without partial uploads');
        $payload = ['action' => 'upload', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => 1, 'title' => 'Shure Workbench', 'category' => 'wireless', 'version_note' => 'Initial'];
        $bytes = str_repeat("WWB\0", 50 * 1024 * 1024 / 4);
        $r = $request('/index.php?page=production&id=1&job=1', $payload, ['name' => 'wireless.shw', 'content' => $bytes]); verify($r['status'] === 303, 'HTTP actual 50 MiB binary upload accepted');
        $d = one("SELECT * FROM documents WHERE title = 'Shure Workbench' ORDER BY id DESC LIMIT 1");
        $v1 = one('SELECT * FROM file_versions WHERE document_id = ?', [$d['id']]);
        verify($v1['sha256'] === hash('sha256', $bytes), 'Uploaded bytes retain original checksum');
        unset($payload['title'], $payload['category']); $payload['document_id'] = $d['id']; $payload['version_note'] = 'Neue Koordination';
        $r = $request('/index.php?page=production&id=1&job=1', $payload, ['name' => 'wireless-v2.shw', 'content' => $bytes . 'version2']); verify($r['status'] === 303, 'HTTP new file version accepted');
        $v2 = one('SELECT * FROM file_versions WHERE document_id = ? ORDER BY version DESC LIMIT 1', [$d['id']]); verify((int)$v2['version'] === 2, 'HTTP versions increment');
        $r = $request('/index.php?page=download&version=' . $v1['id']); verify($r['status'] === 200 && $r['body'] === $bytes, 'HTTP previous file version still downloadable');
        $r = $request('/index.php?page=download&preview=1&version=' . $v2['id']); verify(str_contains(implode(' ', $r['headers']), 'attachment;'), 'Proprietary files are download-only');
        $payload['production_id'] = 2;
        $r = $request('/index.php?page=production&id=2', $payload, ['name' => 'wrong.shw', 'content' => $bytes]); verify($r['status'] === 404, 'HTTP upload rejects foreign job');
        // Create freelancer grant, then verify web sessions enforce it on downloads too.
        query('INSERT INTO production_access (production_id, user_id) VALUES (1, 3)');
        $request('/index.php', ['action' => 'logout', 'csrf' => $csrf]);
        $r = $request('/index.php'); $csrf = $token($r['body']);
        $request('/index.php', ['action' => 'login', 'csrf' => $csrf, 'email' => 'user2@example.invalid', 'password' => 'test-password-only']);
        $r = $request('/index.php'); $csrf = $token($r['body']);
        $disciplineForm['csrf'] = $csrf;
        $r = $request('/index.php?page=settings', $disciplineForm); verify($r['status'] === 403, 'Freelancer cannot change discipline definitions');
        $templates['csrf'] = $csrf;
        $r = $request('/index.php?page=settings', $templates); verify($r['status'] === 403, 'Freelancer cannot change job templates');
        $r = $request('/index.php?page=production&id=1&job=1', ['action' => 'document_update', 'csrf' => $csrf, 'production_id' => 1, 'job_id' => 1, 'document_id' => $rider['id'], 'title' => 'Forbidden', 'category' => 'rider']); verify($r['status'] === 403, 'Freelancer cannot change document category');
        $r = $request('/index.php?page=account', ['action' => 'avatar_upload', 'csrf' => $csrf, 'user_id' => 1], ['field' => 'avatar', 'name' => 'freelancer.png', 'content' => $png]);
        verify($r['status'] === 303 && user_avatar_key(3) !== '' && user_avatar_key(1) === $adminAvatar, 'Freelancer can upload own picture without changing another user');
        $firstAvatar = user_avatar_key(3);
        $r = $request('/index.php?page=avatar&user_id=1'); verify($r['status'] === 403, 'Freelancer cannot retrieve admin profile image');
        $smallPng = "\x89PNG\r\n\x1a\n" . $chunk('IHDR', pack('NNCCCCC', 1, 1, 8, 6, 0, 0, 0)) . $chunk('IDAT', gzcompress("\0\x10\x60\xc0\xff")) . $chunk('IEND', '');
        $r = $request('/index.php?page=account', ['action' => 'avatar_upload', 'csrf' => $csrf], ['field' => 'avatar', 'name' => 'new.png', 'content' => $smallPng]);
        verify($r['status'] === 303 && user_avatar_key(3) !== $firstAvatar && is_file(storage_path($firstAvatar)), 'Profile picture can be replaced while previous blob is retained');
        $newAvatar = user_avatar_key(3);
        $r = $request('/index.php?page=avatar'); verify($r['status'] === 200 && $r['body'] === $smallPng, 'Profile endpoint immediately serves replacement image');
        $r = $request('/index.php?page=account', ['action' => 'avatar_remove', 'csrf' => 'wrong']); verify($r['status'] === 403 && user_avatar_key(3) === $newAvatar, 'Removing a profile picture requires valid CSRF');
        $r = $request('/index.php?page=account', ['action' => 'avatar_remove', 'csrf' => $csrf, 'user_id' => 1]); verify($r['status'] === 303 && user_avatar_key(3) === '' && user_avatar_key(1) === $adminAvatar, 'Profile removal affects own account only');
        $r = $request('/index.php?page=avatar'); verify($r['status'] === 404 && is_file(storage_path($newAvatar)), 'Removed picture is no longer served; stored files remain intact');
        $r = $request('/index.php?page=download&version=' . $v1['id']); verify($r['status'] === 200, 'HTTP freelancer can download granted file');
        $r = $request('/index.php?page=production&id=2'); verify($r['status'] === 403, 'HTTP freelancer cannot open other production');
        $r = $request('/index.php', ['action' => 'archive', 'csrf' => $csrf, 'production_id' => 1]); verify($r['status'] === 403, 'HTTP freelancer cannot mutate via forged POST');
        query('DELETE FROM production_access WHERE production_id = 1 AND user_id = 3');
        $r = $request('/index.php?page=download&version=' . $v1['id']); verify($r['status'] === 403, 'HTTP revoked file access denied');
        query('UPDATE users SET must_change_password = 1 WHERE id = 3');
        $r = $request('/index.php'); verify(str_contains($r['body'], 'temporäres Passwort'), 'HTTP forced password change shown'); $csrf = $token($r['body']);
        $r = $request('/index.php', ['action' => 'password', 'csrf' => $csrf, 'current_password' => 'test-password-only', 'password' => 'new-test-password-only', 'password_confirmation' => 'new-test-password-only']); verify($r['status'] === 303, 'HTTP password change succeeds');
        $r = $request('/index.php'); verify(str_contains($r['body'], 'Produktionen im Blick.'), 'HTTP password change preserves current session');
        query('UPDATE users SET password_hash = ? WHERE id = 3', [password_hash('reset-password-only', PASSWORD_DEFAULT)]);
        $r = $request('/index.php'); verify(str_contains($r['body'], 'Willkommen zurück'), 'HTTP password reset invalidates existing session');
    } catch (Throwable $e) {
        if (is_file($log)) fwrite(STDERR, file_get_contents($log));
        throw $e;
    } finally { proc_terminate($server); proc_close($server); }
}
