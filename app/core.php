<?php
declare(strict_types=1);
require_once __DIR__.'/local-login.php';
require_once __DIR__.'/portal-session-access.php';
require_once __DIR__.'/portal-updater/maintenance.php';
function updater_state_path(array $configuration): string {
 $root=realpath(dirname(__DIR__));$storage=realpath($configuration['storage']??dirname(__DIR__).'/storage');$public=realpath(dirname(__DIR__).'/public');
 if($storage&&($storage===$root||str_starts_with($storage,$root.'/'))&&$storage!==$public&&!str_starts_with($storage,$public.'/'))return $storage.'/.portal-updater';
 return $root.'/.portal-updater';
}

$updaterConfigFile=defined('PRODUCTION_CLOUD_CONFIG')?PRODUCTION_CLOUD_CONFIG:dirname(__DIR__).'/config.local.php';
if(is_file($updaterConfigFile)) {
 $updaterConfig=require $updaterConfigFile;$updaterState=updater_state_path($updaterConfig);
 $legacyUpdaterState=($updaterConfig['storage']??dirname(__DIR__).'/storage').'/.portal-updater';
 $updaterRecovery=in_array($_GET['page']??'',['updates','forgot','reset','portal-login'],true)||($_POST['action']??'')==='login'||defined('PRODUCTION_CLOUD_PORTAL_CALLBACK');
 if($legacyUpdaterState!==$updaterState)PortalSuiteUpdater\maintenance($legacyUpdaterState,$updaterRecovery,'index.php?page=updates');
 PortalSuiteUpdater\maintenance($updaterState,$updaterRecovery,'index.php?page=updates');
}
if(PHP_SAPI!=='cli' && is_file(__DIR__.'/portal-updater'.'/cleanup.php') && is_file(__DIR__.'/portal-updater'.'/program-files.php'))try{
    require_once __DIR__.'/portal-updater'.'/cleanup.php';
    \PortalSuiteMaintenance\Cleanup::register(['root'=>dirname(__DIR__),'webroot'=>dirname(__DIR__).'/public','state'=>$updaterState??'','protected_roots'=>[$updaterConfig['storage']??'', $updaterConfigFile]]);
}catch(\Throwable $ignored){}


const STATUSES = ['planning' => 'In Planung', 'confirmed' => 'Bestätigt', 'running' => 'In Durchführung', 'completed' => 'Abgeschlossen', 'archived' => 'Archiviert'];
const DISCIPLINES = ['general' => 'Allgemein', 'roof' => 'Dach & Rigging', 'audio' => 'Beschallung', 'lighting' => 'Licht', 'video' => 'Video', 'wireless' => 'Funk & Frequenzen'];
const CATEGORIES = ['photo' => 'Fotos', 'material' => 'Materiallisten', 'drawing' => 'Zeichnungen / Vectorworks', 'rider' => 'Technical Rider', 'console' => 'Pultfiles · grandMA / WING / M32 / Yamaha', 'wireless' => 'Shure Wireless Workbench', 'frequency' => 'Frequenzkoordination', 'other' => 'Weitere Dokumente'];
const ROLES = ['admin' => 'Administrator', 'member' => 'Mitarbeiter', 'freelancer' => 'Freelancer'];

function config(): array {
    static $config;
    if ($config === null) {
        $file = defined('PRODUCTION_CLOUD_CONFIG') ? PRODUCTION_CLOUD_CONFIG : dirname(__DIR__) . '/config.local.php';
        if (!is_file($file)) throw new RuntimeException('Konfiguration fehlt. Bitte zuerst die Installation ausführen; siehe README.');
        $config = require $file;
        $base = $config['base_path'] ?? '';
        if ($base !== '' && (!preg_match('~^/[a-zA-Z0-9/_-]+$~D', $base) || str_ends_with($base, '/'))) throw new RuntimeException('Ungültiger base_path.');
        $storage = $config['storage'] ?? '';
        if ($storage === '' || !is_dir($storage) || !is_writable($storage)) throw new RuntimeException('Privater Speicher fehlt oder ist nicht beschreibbar.');
        $public = realpath(dirname(__DIR__) . '/public');
        if (str_starts_with(realpath($storage) . '/', $public . '/')) throw new RuntimeException('Speicher muss außerhalb von public liegen.');
    }
    return $config;
}
function db(): PDO {
    static $pdo;
    if (!$pdo) {
        $c = config()['database'];
        $pdo = new PDO($c['dsn'], $c['user'], $c['password'], [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_DEFAULT_FETCH_MODE => PDO::FETCH_ASSOC, PDO::ATTR_EMULATE_PREPARES => false]);
    }
    return $pdo;
}
function query(string $sql, array $params = []): PDOStatement { $s = db()->prepare($sql); $s->execute($params); return $s; }
function one(string $sql, array $params = []): ?array { return query($sql, $params)->fetch() ?: null; }
function all(string $sql, array $params = []): array { return query($sql, $params)->fetchAll(); }
function e(mixed $value): string { return htmlspecialchars((string)($value ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8'); }
function url(array $params = []): string { return (config()['base_path'] ?? '') . '/index.php' . ($params ? '?' . http_build_query($params) : ''); }
function asset(string $name): string {
    static $versions = [];
    if (!isset($versions[$name])) {
        $file = dirname(__DIR__) . '/public/assets/' . $name;
        $hash = is_file($file) && is_readable($file) ? hash_file('sha256', $file) : false;
        $versions[$name] = is_string($hash) ? substr($hash, 0, 12) : '';
    }
    return (config()['base_path'] ?? '') . '/assets/' . $name . ($versions[$name] !== '' ? '?v=' . $versions[$name] : '');
}
function redirect(array $params = []): never { header('Location: ' . url($params), true, 303); exit; }
function fail(int $code, string $message): never { http_response_code($code); throw new DomainException($message, $code); }
function async_upload_request(): bool {
    return ($_SERVER['REQUEST_METHOD'] ?? '') === 'POST' && ($_SERVER['HTTP_X_REQUESTED_WITH'] ?? '') === 'XMLHttpRequest' && str_contains($_SERVER['HTTP_ACCEPT'] ?? '', 'application/json');
}
function json_response(array $data, int $status = 200): never {
    http_response_code($status); header('Content-Type: application/json; charset=utf-8');
    echo json_encode($data, JSON_UNESCAPED_UNICODE | JSON_THROW_ON_ERROR); exit;
}
function flash(string $message): void { $_SESSION['flash'] = $message; }
function csrf(): string { return '<input type="hidden" name="csrf" value="' . e($_SESSION['csrf']) . '">'; }
function csrf_check(): void { if (!hash_equals($_SESSION['csrf'], (string)($_POST['csrf'] ?? ''))) fail(403, 'Sitzung abgelaufen. Bitte Seite neu laden.'); }
function current_user(): ?array { return isset($_SESSION['user_id']) ? one('SELECT * FROM users WHERE id = ? AND active = 1', [$_SESSION['user_id']]) : null; }
function editor(array $user): bool { return in_array($user['role'], ['admin', 'member'], true); }
function require_editor(array $user): void { if (!editor($user)) fail(403, 'Dieser Zugang hat nur Leserechte.'); }
function require_admin(array $user): void { if ($user['role'] !== 'admin') fail(403, 'Nur für Administratoren.'); }
function production(int $id, array $user): array {
    $p = one('SELECT * FROM productions WHERE id = ?', [$id]);
    if (!$p) fail(404, 'Produktion nicht gefunden.');
    if (!editor($user) && !one('SELECT user_id FROM production_access WHERE production_id = ? AND user_id = ?', [$id, $user['id']])) fail(403, 'Diese Produktion wurde für dich nicht freigegeben.');
    return $p;
}
function job(int $id, int $productionId): array {
    $j = one('SELECT * FROM jobs WHERE id = ? AND production_id = ?', [$id, $productionId]);
    if (!$j) fail(404, 'Unterjob nicht gefunden.');
    return $j;
}
function text_input(string $key, int $max = 200, bool $required = false): string {
    $value = trim((string)($_POST[$key] ?? ''));
    if (($required && $value === '') || strlen($value) > $max) throw new InvalidArgumentException('Bitte das Feld „' . $key . '“ ausfüllen und die maximale Länge beachten.');
    return $value;
}
function choice(string $key, array $options): string { $v = (string)($_POST[$key] ?? ''); if (!array_key_exists($v, $options)) throw new InvalidArgumentException('Ungültige Auswahl: ' . $key); return $v; }
function valid_date(string $value): ?string {
    if ($value === '') return null;
    $d = DateTimeImmutable::createFromFormat('!Y-m-d', $value);
    if (!$d || $d->format('Y-m-d') !== $value) throw new InvalidArgumentException('Ungültiges Datum.');
    return $value;
}
function production_values(array $existing = []): array {
    $start = valid_date((string)($_POST['start_date'] ?? '')); $end = valid_date((string)($_POST['end_date'] ?? ''));
    if ($start && $end && $end < $start) throw new InvalidArgumentException('Das Enddatum muss nach dem Startdatum liegen.');
    return [text_input('title', 200, true), text_input('customer'), text_input('location'), text_input('contact', 255), $start, $end, dated_production_status(choice('status', STATUSES), $start, $end), array_key_exists('notes', $_POST) ? text_input('notes', 200000) : ($existing['notes'] ?? ''), array_key_exists('rider', $_POST) ? text_input('rider', 200000) : ($existing['rider'] ?? '')];
}
function settings(): array {
    $s = ['app_name' => 'Production Cloud', 'company_name' => '', 'accent' => '#0d6efd', 'logo' => ''];
    foreach (all("SELECT * FROM settings WHERE setting_key NOT LIKE ? ESCAPE '!' AND setting_key NOT LIKE ? ESCAPE '!' AND setting_key NOT LIKE ? ESCAPE '!' AND setting_key NOT LIKE ? ESCAPE '!' AND setting_key NOT LIKE ? ESCAPE '!' AND setting_key NOT LIKE ? ESCAPE '!'", ['user!_avatar!_%', 'document!_version!_%', 'remember!_%', 'password!_reset!_%', 'job!_template!_%', 'portal!_%']) as $row) $s[$row['setting_key']] = $row['setting_value'];
    if (!preg_match('/^#[a-fA-F0-9]{6}$/D', $s['accent'])) $s['accent'] = '#0d6efd';
    if (!isset($s['header_color']) || !preg_match('/^#[a-fA-F0-9]{6}$/D', $s['header_color'])) $s['header_color'] = $s['accent'];
    return $s;
}
function setting_write(string $key, string $value): void {
    $upsert = db()->getAttribute(PDO::ATTR_DRIVER_NAME) === 'sqlite'
        ? 'ON CONFLICT(setting_key) DO UPDATE SET setting_value = excluded.setting_value'
        : 'ON DUPLICATE KEY UPDATE setting_value = VALUES(setting_value)';
    query('INSERT INTO settings (setting_key, setting_value) VALUES (?, ?) ' . $upsert, [$key, $value]);
}
function user_avatar_key(int $userId): string {
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['user_avatar_' . $userId]);
    $key = $row['setting_value'] ?? '';
    return preg_match('/^[a-f0-9]{64}$/D', $key) ? $key : '';
}
function image_upload_received(string $field): array {
    $file = upload_received($field);
    $image = @getimagesize($file['tmp_name']);
    if (!in_array($file['mime'], ['image/png', 'image/jpeg', 'image/webp'], true) || !$image || $image[0] < 1 || $image[1] < 1) throw new InvalidArgumentException('Bitte ein gültiges PNG-, JPG- oder WebP-Bild hochladen.');
    return $file;
}
function bytes_label(int $n): string { return $n >= 1048576 ? number_format($n / 1048576, 1, ',', '.') . ' MB' : number_format($n / 1024, 0, ',', '.') . ' KB'; }
function date_label(?string $date): string { return $date ? (new DateTimeImmutable($date))->format('d.m.Y') : 'Noch offen'; }
function safe_filename(string $name): string { $name = basename(str_replace('\\', '/', $name)); $name = preg_replace('/[\x00-\x1f\x7f]/', '', $name); return preg_match('/^.{1,250}/us', $name, $match) ? $match[0] : 'Datei'; }
function password_validate(string $password): void { if (strlen($password) < 12 || strlen($password) > 72) throw new InvalidArgumentException('Passwörter müssen 12 bis 72 Bytes (bei Umlauten entsprechend weniger Zeichen) lang sein.'); }
function upload_received(string $field = 'file'): array {
    return validate_received_upload($_FILES[$field] ?? []);
}
function validate_received_upload(array $f): array {
    if (($f['error'] ?? UPLOAD_ERR_NO_FILE) !== UPLOAD_ERR_OK) {
        $code = $f['error'] ?? UPLOAD_ERR_NO_FILE;
        throw new InvalidArgumentException(in_array($code, [UPLOAD_ERR_INI_SIZE, UPLOAD_ERR_FORM_SIZE], true) ? 'Datei zu groß. Bitte PHP-Uploadlimit und App-Limit prüfen.' : 'Upload fehlgeschlagen. Bitte eine Datei auswählen und erneut versuchen.');
    }
    if (!is_string($f['tmp_name'] ?? null) || !is_string($f['name'] ?? null)) throw new InvalidArgumentException('Ungültiger Upload.');
    $size = filesize($f['tmp_name']);
    if ($size === false || $size < 1 || $size > config()['max_upload_bytes']) throw new InvalidArgumentException('Die Datei ist leer oder überschreitet das Uploadlimit.');
    if (!is_uploaded_file($f['tmp_name'])) throw new InvalidArgumentException('Ungültiger Upload.');
    $f['size'] = $size;
    $f['name'] = safe_filename($f['name']);
    $f['mime'] = (new finfo(FILEINFO_MIME_TYPE))->file($f['tmp_name']) ?: 'application/octet-stream';
    return $f;
}
function storage_path(string $key): string {
    if (!preg_match('/^[a-f0-9]{64}$/D', $key)) throw new RuntimeException('Ungültiger Speicherschlüssel.');
    return config()['storage'] . '/' . $key;
}
function store_upload(array $f): string {
    $key = bin2hex(random_bytes(32));
    if (!move_uploaded_file($f['tmp_name'], storage_path($key))) throw new RuntimeException('Datei konnte nicht gespeichert werden.');
    chmod(storage_path($key), 0600);
    return $key;
}
function stream_file(string $path, string $name, string $mime, bool $inline): never {
    if (!is_file($path)) fail(404, 'Datei fehlt im Speicher. Bitte Backup prüfen.');
    $allowed = ['image/jpeg', 'image/png', 'image/gif', 'image/webp', 'application/pdf'];
    if (!$inline || !in_array($mime, $allowed, true)) { $inline = false; $mime = 'application/octet-stream'; }
    header('Content-Type: ' . $mime);
    header('Content-Length: ' . filesize($path));
    header("Content-Disposition: " . ($inline ? 'inline' : 'attachment') . "; filename=\"download\"; filename*=UTF-8''" . rawurlencode(safe_filename($name)));
    header("Content-Security-Policy: sandbox; default-src 'none'; style-src 'unsafe-inline'");
    session_write_close(); readfile($path); exit;
}

require_once __DIR__ . '/workflows.php';
require_once __DIR__ . '/file-deletion.php';

require_once __DIR__ . '/remember.php';

require_once __DIR__ . '/password-reset.php';

function bootstrap_status(string $status): string {
    return match ($status) { 'planning' => 'text-bg-warning', 'confirmed' => 'text-bg-primary', 'running' => 'text-bg-success', 'completed' => 'text-bg-info', default => 'text-bg-secondary' };
}
function bootstrap_theme(string $accent, ?string $headerColor = null): string {
    if (!preg_match('/^#[a-fA-F0-9]{6}$/D', $accent)) $accent = '#0d6efd';
    if ($headerColor === null || !preg_match('/^#[a-fA-F0-9]{6}$/D', $headerColor)) $headerColor = $accent;
    $rgb = array_map('hexdec', str_split(substr($accent, 1), 2));
    $text = brand_ink($accent);
    $hover = '#' . implode('', array_map(fn($v) => str_pad(dechex((int)round($v * .85)), 2, '0', STR_PAD_LEFT), $rgb));
    $hoverRgb = array_map(fn($v) => (int)round($v * .85), $rgb);
    $hoverText = brand_ink($hover);
    $channels = implode(',', $rgb);
    return ':root{--bs-primary:' . $accent . ';--bs-primary-rgb:' . $channels . ';--bs-link-color:' . $accent . ';--bs-link-color-rgb:' . $channels . ';--bs-link-hover-color:' . $hover . ';--bs-link-hover-color-rgb:' . implode(',', $hoverRgb) . ';--bs-focus-ring-color:rgba(' . $channels . ',.25);}'
        . '.dropdown-menu{--bs-dropdown-link-active-bg:' . $accent . ';--bs-dropdown-link-active-color:' . $text . ';--bs-dropdown-link-hover-bg:' . $hover . ';--bs-dropdown-link-hover-color:' . $hoverText . ';}'
        . '.form-control:focus,.form-select:focus,.form-check-input:focus,.btn-close:focus{border-color:' . $accent . ';box-shadow:0 0 0 .25rem rgba(' . $channels . ',.25);}'
        . '.form-check-input:checked{background-color:' . $accent . ';border-color:' . $accent . ';}'
        . '.place-results .list-group-item-action:hover,.place-results .list-group-item-action:focus{background-color:' . $hover . ';color:' . $hoverText . ';}.place-results [aria-selected=true]{background-color:' . $accent . ';color:' . $text . ';}'
        . '.pc-header{background-color:' . $headerColor . '!important;--pc-header-color:' . $headerColor . ';--pc-header-ink:' . brand_ink($headerColor) . ';--bs-navbar-color:var(--pc-header-ink);--bs-navbar-hover-color:var(--pc-header-ink);--bs-navbar-active-color:var(--pc-header-ink);--bs-navbar-brand-color:var(--pc-header-ink);--bs-navbar-brand-hover-color:var(--pc-header-ink);color:var(--pc-header-ink);}.brand-preview{background:' . $headerColor . ';color:' . brand_ink($headerColor) . ';}'
        . '.btn-primary{--bs-btn-bg:' . $accent . ';--bs-btn-border-color:' . $accent . ';--bs-btn-color:' . $text . ';--bs-btn-hover-bg:' . $hover . ';--bs-btn-hover-border-color:' . $hover . ';--bs-btn-hover-color:' . $hoverText . ';--bs-btn-active-bg:' . $hover . ';--bs-btn-active-border-color:' . $hover . ';--bs-btn-active-color:' . $hoverText . ';--bs-btn-disabled-bg:' . $accent . ';--bs-btn-disabled-border-color:' . $accent . ';--bs-btn-disabled-color:' . $text . ';--bs-btn-focus-shadow-rgb:' . $channels . ';}'
        . '.btn-outline-primary{--bs-btn-color:' . $accent . ';--bs-btn-border-color:' . $accent . ';--bs-btn-hover-bg:' . $accent . ';--bs-btn-hover-border-color:' . $accent . ';--bs-btn-hover-color:' . $text . ';--bs-btn-active-bg:' . $hover . ';--bs-btn-active-border-color:' . $hover . ';--bs-btn-active-color:' . $hoverText . ';--bs-btn-disabled-color:' . $accent . ';--bs-btn-disabled-border-color:' . $accent . ';--bs-btn-focus-shadow-rgb:' . $channels . ';}';
}

function brand_ink(string $color): string {
    if (!preg_match('/^#[a-fA-F0-9]{6}$/D', $color)) $color = '#0d6efd';
    $rgb = array_map(fn($v) => hexdec($v) / 255, str_split(substr($color, 1), 2));
    $linear = array_map(fn($v) => $v <= .04045 ? $v / 12.92 : pow(($v + .055) / 1.055, 2.4), $rgb);
    $luminance = .2126 * $linear[0] + .7152 * $linear[1] + .0722 * $linear[2];
    return 1.05 / ($luminance + .05) >= 4.5 ? '#ffffff' : '#111111';
}

require_once __DIR__ . '/portal-sso.php';

require_once __DIR__ . '/model-preview.php';

require_once __DIR__ . '/production-status.php';

require_once __DIR__ . '/place-search.php';

require_once __DIR__ . '/job-notes.php';
require_once __DIR__ . '/production-notes.php';

require_once __DIR__ . '/scene-selection.php';

require_once __DIR__ . '/m32-show.php';
