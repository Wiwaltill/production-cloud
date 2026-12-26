<?php
declare(strict_types=1);
header('X-Robots-Tag: noindex, nofollow');
require_once dirname(__DIR__).'/app/saml/SamlSp.php';
if(defined('PRODUCTION_CLOUD_PORTAL_CALLBACK') || ($_GET['page']??'')==='portal-login')PortalSuiteSaml\SamlSp::bridge();
require dirname(__DIR__) . '/app/core.php';
require dirname(__DIR__) . '/app/actions.php';
require dirname(__DIR__) . '/app/views.php';

ini_set('display_errors', '0');
header('X-Content-Type-Options: nosniff');
header('X-Frame-Options: DENY');
header('Referrer-Policy: same-origin');
header('Cache-Control: no-store');
header("Content-Security-Policy: default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; connect-src 'self' blob:; object-src 'none'; base-uri 'none'; form-action 'self'; frame-ancestors 'none'");
$renderBuffer = false;
$jsonUpload = async_upload_request();
try {
    $configurationFile = defined('PRODUCTION_CLOUD_CONFIG') ? PRODUCTION_CLOUD_CONFIG : dirname(__DIR__) . '/config.local.php';
    if (!is_file($configurationFile) && $jsonUpload) fail(503, 'Die Anwendung ist noch nicht eingerichtet.');
    if (!is_file($configurationFile)) { header('Location: install.php', true, 303); exit; }
    $c = config();
    session_name('production_cloud');
    session_start(['use_strict_mode' => 1, 'cookie_httponly' => 1, 'cookie_secure' => $c['secure_cookies'], 'cookie_samesite' => 'Lax', 'cookie_path' => ($c['base_path'] ?: '') . '/']);
    if (!isset($_SESSION['csrf'])) $_SESSION['csrf'] = bin2hex(random_bytes(32));
    // Expire idle sessions and invalidate sessions after a password reset/change.
    if(($_SERVER['HTTP_X_PORTAL_SESSION_CHECK']??'')==='1')unset($_SESSION['portal_access_check']);
    $user = current_user();
    if ($user && ((isset($_SESSION['last_seen']) && $_SESSION['last_seen'] < time() - 7200) || (isset($_SESSION['auth_hash']) && !hash_equals($_SESSION['auth_hash'], hash('sha256', $user['password_hash']))))) {
        unset($_SESSION['user_id'], $_SESSION['auth_hash']); $user = null; session_regenerate_id(true);
    }
    if ($user && isset($_SESSION['portal_auth'])) {
        $portal = portal_sso_config();
        $binding = $portal && is_string($_SESSION['portal_subject'] ?? null) ? one('SELECT setting_value FROM settings WHERE setting_key = ?', [portal_identity_key($portal, $_SESSION['portal_subject'])]) : null;
        $binding = json_decode($binding['setting_value'] ?? '', true);
        if (!portal_sso_enabled($portal) || !hash_equals($_SESSION['portal_auth'], portal_sso_fingerprint($portal)) || ($binding['id'] ?? null) !== (int)$user['id'] || ($binding['email'] ?? null) !== $user['email'] || !PortalSessionAccess\sessionAllowed($portal, $_SESSION['portal_subject'] ?? null, portal_sso_fingerprint($portal), 'portal_sso_request',null,$_SESSION['portal_service_menu']['ticket']??null)) {
            $_SESSION = ['csrf' => bin2hex(random_bytes(32)),'signed_out'=>true]; $user = null; session_regenerate_id(true);
        }
    }
    $portalConfigured=!empty(portal_sso_config()['enabled']);
    if($portalConfigured && $user && !isset($_SESSION['portal_auth'])) {unset($_SESSION['user_id'],$_SESSION['auth_hash']);$user=null;}
    if (!$user && !$portalConfigured) $user = remember_restore();
    if(($_SERVER['HTTP_X_PORTAL_SESSION_CHECK']??'')==='1'){header('Cache-Control: no-store');header('Content-Type: application/json');echo json_encode(['active'=>$user!==null,'sso'=>isset($_SESSION['portal_auth'])]);exit;}
    if ($user) { $_SESSION['last_seen'] = time(); $_SESSION['auth_hash'] = hash('sha256', $user['password_hash']); }
    capture_instance_url($user);
    if ($user) portal_refresh();
    $page = defined('PRODUCTION_CLOUD_PORTAL_CALLBACK') ? 'portal-login' : (string)($_GET['page'] ?? 'dashboard');
    if ($page === 'theme') {
        if(!in_array($_SERVER['REQUEST_METHOD']??'GET',['GET','HEAD'],true)){header('Allow: GET, HEAD');http_response_code(405);exit;}
        header('Content-Type: text/css; charset=utf-8'); echo bootstrap_theme(portal_display_settings(settings())['accent'], portal_display_settings(settings())['header_color']); exit;
    }
    if($page==='settings')require dirname(__DIR__).'/app/portal-pairing-adapter.php';
    if ($page === 'updates' && $user) { require_admin($user); require dirname(__DIR__) . '/app/updater.php'; exit; }
    if ($page === 'm32-companions') m32_show_companions_route($user);
    if ($page === 'scene-selection') scene_selection_route($user);
    if ($page === 'place-search') place_search_route($user);
    if ($page === 'portal-login') { header('Referrer-Policy: no-referrer'); if ($user && $_SERVER['REQUEST_METHOD']==='GET') redirect(); portal_login_route(); }
    if ($page === 'reset' && (isset($_GET['user']) || isset($_GET['token']))) {
        unset($_SESSION['password_reset_claim']);
        if (is_string($_GET['user'] ?? null) && is_string($_GET['token'] ?? null) && preg_match('/^[1-9][0-9]{0,19}$/D', $_GET['user']) && preg_match('/^[a-f0-9]{64}$/D', $_GET['token'])) {
            $_SESSION['password_reset_claim'] = ['user' => $_GET['user'], 'hash' => hash('sha256', $_GET['token'])];
        }
        // Strip the secret from subsequent URLs, forms and referrers. GET never consumes it.
        redirect(['page' => 'reset']);
    }
    if ($user && in_array($page, ['dashboard', 'production'], true)) sync_production_statuses();
    $error = null;
    if ($_SERVER['REQUEST_METHOD'] === 'POST') {
        if (empty($_POST) && (int)($_SERVER['CONTENT_LENGTH'] ?? 0) > 0) throw new InvalidArgumentException('Die Anfrage überschreitet das PHP-Uploadlimit. Bitte kleinere Datei wählen oder post_max_size erhöhen.');
        if ($jsonUpload && !in_array($_POST['action'] ?? '', ['upload', 'document_delete', 'version_delete', 'job_create', 'production_update', 'job_update', 'material_save', 'material_delete', 'job_note_save', 'job_note_delete', 'job_note_reorder', 'job_note_color'], true)) throw new InvalidArgumentException('Ungültige Hintergrundaktion.');
        try { handle_action($user); }
        catch (InvalidArgumentException $ex) { if ($jsonUpload) throw $ex; $error = $ex->getMessage(); http_response_code(422); }
    }
    if (in_array($page, ['forgot', 'reset'], true)) { render_password_recovery($page, $error); exit; }
    if (!$user) {
        if ($page === 'avatar') fail(401, 'Bitte zuerst anmelden.');
        if ($portalConfigured && empty($_SESSION['signed_out']) && !isset($_SESSION['portal_login_error'])) {
            $_SESSION['portal_return_to']=PortalSuiteSaml\SamlSp::returnTarget($_SERVER['REQUEST_URI']??null,url());
            header('Location: '.portal_sso_login_url(),true,303);exit;
        }
        render_login($error); exit;
    }
    if ($page === 'avatar') {
        if (isset($_GET['user_id']) && (int)$_GET['user_id'] !== (int)$user['id']) fail(403, 'Profilbilder sind nur für das eigene Konto abrufbar.');
        $key = user_avatar_key((int)$user['id']);
        if ($key === '') fail(404, 'Kein Profilbild hinterlegt.');
        $path = storage_path($key);
        if (!is_file($path)) fail(404, 'Profilbild nicht gefunden.');
        $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
        stream_file($path, 'Profilbild', $mime ?: 'application/octet-stream', true);
    }
    if ($user['must_change_password']) $page = 'account';
    if ($page === 'download') {
        $v = one('SELECT v.*, d.production_id FROM file_versions v JOIN documents d ON d.id = v.document_id WHERE v.id = ?', [(int)($_GET['version'] ?? 0)]);
        if (!$v) fail(404, 'Dateiversion nicht gefunden.');
        production((int)$v['production_id'], $user);
        stream_file(storage_path($v['storage_key']), $v['original_name'], $v['mime'], isset($_GET['preview']));
    }
    if ($page === 'logo') {
        $key = match ($_GET['source'] ?? '') { 'local' => settings()['logo'], 'portal' => portal_sso_config()['branding']['logo_key'] ?? '', default => portal_display_settings(settings())['logo'] }; if (!$key) fail(404, 'Kein Logo hinterlegt.');
        $path = storage_path($key); $mime = (new finfo(FILEINFO_MIME_TYPE))->file($path);
        stream_file($path, 'Logo', $mime ?: 'application/octet-stream', true);
    }

    // Buffer HTML until access checks/rendering succeed, so errors retain their HTTP status.
    ob_start(); $renderBuffer = true;
    render_header($user, $page);
    if ($error) echo '<div class="alert alert-danger" role="alert">' . e($error) . '</div>';
    if (isset($_SESSION['flash'])) { echo '<div class="alert alert-info" role="status">' . e($_SESSION['flash']) . '</div>'; unset($_SESSION['flash']); }
    switch ($page) {
        case 'dashboard': render_dashboard($user); break;
        case 'production': render_production($user); break;
        case 'new': require_editor($user); render_new(); break;
        case 'settings': require_admin($user); render_settings(); break;
        case 'users': require_admin($user); render_users($user); break;
        case 'account': render_account($user); break;
        default: fail(404, 'Seite nicht gefunden.');
    }
    render_footer();
    ob_end_flush(); $renderBuffer = false;
} catch (Throwable $ex) {
    if ($renderBuffer) ob_end_clean();
    $known = $ex instanceof DomainException || $ex instanceof InvalidArgumentException;
    $status = $ex instanceof DomainException ? $ex->getCode() : ($known ? 422 : 500);
    http_response_code($status >= 400 && $status <= 599 ? $status : 500);
    if (!$known) error_log('Production Cloud: ' . $ex->getMessage());
    $message = $known ? $ex->getMessage() : 'Die Anwendung ist derzeit nicht verfügbar. Bitte Installation, Datenbank und Serverprotokoll prüfen.';
    if ($jsonUpload) json_response(['ok' => false, 'message' => $message], http_response_code());
    echo '<!doctype html><html lang="de"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Production Cloud</title><body><main><h1>Anfrage nicht abgeschlossen</h1><p>' . e($message) . '</p><p><a href="index.php">Zur Startseite</a> · <a href="install.php">Installationshilfe</a></p></main></body></html>';
}
