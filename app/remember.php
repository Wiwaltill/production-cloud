<?php
declare(strict_types=1);

const REMEMBER_COOKIE = 'production_cloud_remember';
const REMEMBER_SECONDS = 30 * 86400;

function remember_cookie(string $value, int $expires): void {
    setcookie(REMEMBER_COOKIE, $value, ['expires' => $expires, 'path' => (config()['base_path'] ?: '') . '/',
        'secure' => (bool)config()['secure_cookies'], 'httponly' => true, 'samesite' => 'Lax']);
}
function remember_parts(): ?array {
    $cookie = $_COOKIE[REMEMBER_COOKIE] ?? '';
    if (!is_string($cookie) || !preg_match('/^([1-9][0-9]{0,19}):([a-f0-9]{20}):([a-f0-9]{64})$/D', $cookie, $parts)) return null;
    return ['key' => 'remember_' . $parts[1] . '_' . $parts[2], 'user_id' => $parts[1], 'secret' => $parts[3]];
}
function remember_record(array $parts): ?array {
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', [$parts['key']]);
    if (!$row) return null;
    $record = json_decode($row['setting_value'], true);
    if (!is_array($record) || !is_string($record['hash'] ?? null) || !hash_equals($record['hash'], hash('sha256', $parts['secret']))) return null;
    return $record;
}
function remember_forget(): void {
    $parts = remember_parts();
    if ($parts && remember_record($parts)) query('DELETE FROM settings WHERE setting_key = ?', [$parts['key']]);
    remember_cookie('', time() - 3600);
    unset($_COOKIE[REMEMBER_COOKIE]);
}
function remember_revoke_user(int $userId): void {
    query("DELETE FROM settings WHERE setting_key LIKE ? ESCAPE '!'", ['remember!_' . $userId . '!_%']);
}
function remember_issue(array $user): void {
    remember_forget();
    // Expired device tokens need no background cleanup job or schema migration.
    foreach (all("SELECT * FROM settings WHERE setting_key LIKE ? ESCAPE '!'", ['remember!_' . $user['id'] . '!_%']) as $row) {
        $record = json_decode($row['setting_value'], true);
        if (!is_array($record) || (int)($record['expires'] ?? 0) <= time()) query('DELETE FROM settings WHERE setting_key = ?', [$row['setting_key']]);
    }
    $selector = bin2hex(random_bytes(10)); $secret = bin2hex(random_bytes(32));
    $expires = time() + REMEMBER_SECONDS;
    setting_write('remember_' . $user['id'] . '_' . $selector, json_encode([
        'hash' => hash('sha256', $secret), 'expires' => $expires, 'auth' => hash('sha256', $user['password_hash'])
    ], JSON_THROW_ON_ERROR));
    remember_cookie($user['id'] . ':' . $selector . ':' . $secret, $expires);
}
function remember_restore(): ?array {
    if (!isset($_COOKIE[REMEMBER_COOKIE])) return null;
    $parts = remember_parts();
    $record = $parts ? remember_record($parts) : null;
    $user = $record ? one('SELECT * FROM users WHERE id = ? AND active = 1', [$parts['user_id']]) : null;
    if (!$user || $user['must_change_password'] || (int)($record['expires'] ?? 0) <= time() || !is_string($record['auth'] ?? null) || !hash_equals($record['auth'], hash('sha256', $user['password_hash']))) {
        remember_forget(); return null;
    }
    session_regenerate_id(true);
    $_SESSION['user_id'] = (int)$user['id'];
    $_SESSION['auth_hash'] = hash('sha256', $user['password_hash']);
    $_SESSION['csrf'] = bin2hex(random_bytes(32));
    return $user;
}
