<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/core.php';
$count = 0;
function check(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException('FAIL: ' . $label); $count++; echo 'PASS: ' . $label . "\n"; }
function rejects(callable $fn, string $label): void { try { $fn(); } catch (InvalidArgumentException $e) { check(true, $label); return; } check(false, $label); }
check(e('<script>"&') === '&lt;script&gt;&quot;&amp;', 'HTML output is escaped');
check(valid_date('2028-02-29') === '2028-02-29', 'Leap date accepted');
check(valid_date('') === null, 'Empty date remains unset');
rejects(fn() => valid_date('2026-02-29'), 'Invalid leap date rejected');
rejects(fn() => valid_date('2026-13-01'), 'Invalid month rejected');
rejects(fn() => valid_date('tomorrow'), 'Relative date rejected');
check(safe_filename('../../private/show.vwx') === 'show.vwx', 'Unix paths stripped from filename');
check(safe_filename('C:\\private\\show.show') === 'show.show', 'Windows paths stripped from filename');
check(safe_filename("rider\r\n.pdf") === 'rider.pdf', 'Control characters stripped from filename');
check(safe_filename('') === 'Datei', 'Empty filename has safe fallback');
check(bytes_label(52428800) === '50,0 MB', '50 MB show file size rendered');
check(editor(['role' => 'admin']), 'Admin can edit');
check(editor(['role' => 'member']), 'Member can edit');
check(!editor(['role' => 'freelancer']), 'Freelancer cannot edit');
rejects(fn() => password_validate('short'), 'Short password rejected');
rejects(fn() => password_validate(str_repeat('a', 73)), 'Bcrypt truncation avoided');
password_validate('correct-horse-battery'); check(true, 'Long passphrase accepted');
$_POST = ['title' => 'Weihnachtsmarkt 2026', 'status' => 'planning', 'start_date' => '2026-12-01', 'end_date' => '2026-12-24', 'rider' => 'Strom 32 A'];
$v = production_values(); check($v[0] === 'Weihnachtsmarkt 2026' && $v[8] === 'Strom 32 A', 'Production fields include editable rider');
$_POST['end_date'] = '2026-11-30'; rejects(fn() => production_values(), 'Reversed date range rejected');
$_POST['end_date'] = '2026-12-24'; $_POST['status'] = 'injected'; rejects(fn() => production_values(), 'Unknown production status rejected');
$_SESSION = ['csrf' => 'test-token']; $_POST = ['csrf' => 'wrong'];
try { csrf_check(); check(false, 'Wrong CSRF token rejected'); } catch (DomainException $e) { check($e->getCode() === 403, 'Wrong CSRF token rejected'); }
$_POST = ['csrf' => 'test-token']; csrf_check(); check(true, 'Matching CSRF token accepted');
foreach (json_decode(file_get_contents(__DIR__ . '/category-cases.json'), true) as [$name, $mime, $expected]) check(infer_document_category($name, $mime) === $expected, 'Automatic file category: ' . $name);
$templates = default_job_templates();
$_POST = ['template_id' => 'rigging']; check(new_job_values($templates) === ['Rigging', 'roof'], 'Quick job uses template name without custom title');
$_POST = ['template_id' => 'audio', 'title' => 'FOH & Delay']; check(new_job_values($templates) === ['FOH & Delay', 'audio'], 'Optional custom title overrides template name');
$_POST = ['discipline' => 'video']; check(new_job_values($templates) === ['Video', 'video'], 'Manual job name falls back to selected discipline');
$_POST = ['template_id' => 'deleted']; rejects(fn() => new_job_values($templates), 'Stale template selection rejected');
$input = ['template_id' => ['audio', ''], 'template_name' => ['PA', 'Streaming'], 'template_discipline' => ['audio', 'video']];
$custom = validate_job_templates($input, $templates); check($custom[0]['name'] === 'PA' && $custom[1]['name'] === 'Streaming', 'Template names and custom additions supported');
$input['template_name'][1] = 'pa'; rejects(fn() => validate_job_templates($input, $templates), 'Duplicate template labels rejected');
$_POST = ['title' => 'Titel', 'status' => 'planning']; check(production_values(['rider' => 'Bestehende technische Notiz'])[8] === 'Bestehende technische Notiz', 'Missing legacy rider input does not erase stored notes');
check(strlen(document_title(str_repeat('x', 240) . '.pdf')) === 200, 'Automatic document names fit database field');
check(strlen(document_title(str_repeat('Ä', 140) . '.pdf')) <= 200, 'Unicode document titles remain editable within existing field limits');
echo "\n$count checks passed.\n";
