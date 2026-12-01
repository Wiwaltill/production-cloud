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
echo "\n$count checks passed.\n";
