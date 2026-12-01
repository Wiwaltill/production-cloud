<?php
declare(strict_types=1);

function run_upload_limit_checks(string $configPath, callable $request, array $form): void {
    $socket = stream_socket_server('tcp://127.0.0.1:0', $errno, $errstr);
    if (!$socket) throw new RuntimeException('Cannot reserve upload-limit test port.');
    $address = stream_socket_get_name($socket, false); fclose($socket);
    $root = dirname(__DIR__); $log = dirname($configPath) . '/upload-limits.log';
    $environment = getenv(); $environment['PRODUCTION_CLOUD_TEST_HTTP_CONFIG'] = $configPath;
    $server = proc_open([PHP_BINARY, '-d', 'display_errors=0', '-d', 'log_errors=1', '-d', 'upload_max_filesize=1M', '-d', 'post_max_size=1M', '-S', $address, '-t', $root . '/public', $root . '/tests/http-router.php'], [0 => ['pipe', 'r'], 1 => ['file', $log, 'a'], 2 => ['file', $log, 'a']], $pipes, $root, $environment);
    if (!is_resource($server)) throw new RuntimeException('Upload-limit HTTP test server did not start.');
    fclose($pipes[0]);
    try {
        $ready = false;
        for ($i = 0; $i < 50; $i++) {
            $probe = @stream_socket_client('tcp://' . $address, $errno, $errstr, .1);
            if ($probe) { fclose($probe); $ready = true; break; }
            usleep(100000);
        }
        if (!$ready) throw new RuntimeException('Upload-limit server not ready.');
        $base = 'http://' . $address; $path = '/index.php?page=production&id=1&job=1';
        $image = base64_decode('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+jRZkAAAAASUVORK5CYII=') . str_repeat('x', 240 * 1024);
        $files = [];
        for ($i = 1; $i <= 6; $i++) $files[] = ['name' => 'Limit_Photo_' . $i . '.png', 'content' => $image];
        $before = (int)one('SELECT COUNT(*) n FROM documents WHERE production_id = 1 AND job_id = 1')['n'];
        $r = $request($path, $form, $files, true, [], $base);
        verify($r['status'] === 422 && $r['json']['ok'] === false && str_contains($r['json']['message'], 'PHP-Uploadlimit'), 'Combined six-photo request exceeding post_max_size is rejected');
        verify((int)one('SELECT COUNT(*) n FROM documents WHERE production_id = 1 AND job_id = 1')['n'] === $before, 'Rejected combined photo request leaves existing files unchanged');
        foreach ($files as $index => $file) {
            $file['field'] = 'file[]';
            $r = $request($path, $form, $file, true, [], $base);
            verify($r['status'] === 200 && count($r['json']['documents']) === 1 && $r['json']['count'] === $before + $index + 1, 'Sequential photo is immediately committed below request limit: ' . ($index + 1));
            $document = one('SELECT * FROM documents WHERE id = ?', [$r['json']['documents'][0]['id']]);
            verify($document['category'] === 'photo' && str_contains($r['json']['documents'][0]['html'], 'document-thumbnail'), 'Queued photo preserves automatic category and gallery preview');
        }
    } catch (Throwable $e) { if (is_file($log)) fwrite(STDERR, file_get_contents($log)); throw $e; }
    finally { proc_terminate($server); proc_close($server); }
}
