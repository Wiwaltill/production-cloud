<?php
declare(strict_types=1);

const PASSWORD_RESET_NOTICE = 'Falls ein aktiver Zugang zu dieser E-Mail-Adresse existiert, erhältst du einen Link zum Zurücksetzen. Bitte auch den Spamordner prüfen.';

function valid_instance_url(string $url, string $basePath): bool {
    $parts = parse_url($url);
    return filter_var($url, FILTER_VALIDATE_URL) !== false && $parts && ($parts['scheme'] ?? '') === 'https'
        && !isset($parts['user']) && !isset($parts['pass']) && !isset($parts['query']) && !isset($parts['fragment'])
        && !preg_match('/[\\s\\\\]/', $url) && ($parts['path'] ?? '') === $basePath;
}
function instance_url_from_request(array $server, string $basePath): ?string {
    // Never use forwarded headers or paths supplied by the requester.
    $host = $server['HTTP_HOST'] ?? $server['SERVER_NAME'] ?? '';
    if (!is_string($host) || $host === '' || preg_match('~[/?#@\\s\\\\]~', $host)) return null;
    $url = 'https://' . strtolower($host) . $basePath;
    return valid_instance_url($url, $basePath) ? $url : null;
}
function capture_instance_url(?array $user): void {
    // Pin only from an authenticated administrator's own request. Anonymous
    // password-reset requests must never select or replace the email origin.
    if (!$user || $user['role'] !== 'admin') return;
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['public_url']);
    if ($row && valid_instance_url($row['setting_value'], config()['base_path'])) return;
    $url = instance_url_from_request($_SERVER, config()['base_path']);
    if ($url === null) return;
    if ($row) query('UPDATE settings SET setting_value = ? WHERE setting_key = ? AND setting_value = ?', [$url, 'public_url', $row['setting_value']]);
    else query('INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)', ['public_url', $url]);
}
function reset_mail_from(string $from): string {
    $from = trim($from);
    if (!filter_var($from, FILTER_VALIDATE_EMAIL) || preg_match('/[\\r\\n]/', $from)) throw new InvalidArgumentException('Bitte eine gültige Absenderadresse eingeben.');
    return $from;
}
function reset_mail_ready(): bool {
    $s = settings();
    try { reset_mail_from($s['mail_from'] ?? ''); }
    catch (InvalidArgumentException $e) { return false; }
    return function_exists('mail') && valid_instance_url($s['public_url'] ?? '', config()['base_path']);
}
function reset_revoke_user(int $userId): void { query('DELETE FROM settings WHERE setting_key = ?', ['password_reset_' . $userId]); }
function reset_request_allowed(string $email): bool {
    $now = time();
    $limits = [hash('sha256', 'reset-ip:' . ($_SERVER['REMOTE_ADDR'] ?? 'local')) => 10, hash('sha256', 'reset-email:' . $email) => 3];
    ksort($limits); db()->beginTransaction();
    try {
        $allowed = true;
        foreach ($limits as $key => $limit) {
            query('INSERT INTO login_attempts (fingerprint, attempts, last_attempt) VALUES (?, 0, ?) ON DUPLICATE KEY UPDATE fingerprint = VALUES(fingerprint)', [$key, $now]);
            $row = one('SELECT * FROM login_attempts WHERE fingerprint = ? FOR UPDATE', [$key]);
            if ((int)$row['last_attempt'] < $now - 900) query('UPDATE login_attempts SET attempts = 1, last_attempt = ? WHERE fingerprint = ?', [$now, $key]);
            elseif ((int)$row['attempts'] >= $limit) $allowed = false;
            else query('UPDATE login_attempts SET attempts = attempts + 1 WHERE fingerprint = ?', [$key]);
        }
        db()->commit(); return $allowed;
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
}
function request_password_reset(): void {
    if (portal_accounts_locked()) throw new InvalidArgumentException('Passwörter werden bei gekoppeltem SSO im Produktionsportal verwaltet.');
    $email = strtolower(text_input('email', 190, true));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new InvalidArgumentException('Bitte eine gültige E-Mail-Adresse eingeben.');
    if (!reset_mail_ready()) throw new InvalidArgumentException('Der E-Mail-Versand ist noch nicht eingerichtet. Bitte wende dich an den Administrator.');
    if (reset_request_allowed($email)) {
        $user = one('SELECT * FROM users WHERE email = ? AND active = 1', [$email]);
        if ($user && !portal_user_managed((int)$user['id'])) {
            $secret = bin2hex(random_bytes(32));
            $record = json_encode(['hash' => hash('sha256', $secret), 'expires' => time() + 1800, 'auth' => hash('sha256', $user['password_hash'])], JSON_THROW_ON_ERROR);
            setting_write('password_reset_' . $user['id'], $record);
            $s = settings();
            $link = $s['public_url'] . '/index.php?' . http_build_query(['page' => 'reset', 'user' => $user['id'], 'token' => $secret]);
            $body = "Für deinen Zugang wurde ein neues Passwort angefordert.\n\nÖffne diesen Link innerhalb von 30 Minuten:\n" . $link . "\n\nDer Link kann nur einmal verwendet werden. Wenn du das nicht angefordert hast, kannst du diese E-Mail ignorieren. Dein Passwort bleibt unverändert.\n";
            $sent = @mail($user['email'], 'Production Cloud: Passwort zuruecksetzen', $body, ['From' => $s['mail_from'], 'MIME-Version' => '1.0', 'Content-Type' => 'text/plain; charset=UTF-8']);
            if (!$sent) {
                // Do not delete a newer request issued concurrently.
                query('DELETE FROM settings WHERE setting_key = ? AND setting_value = ?', ['password_reset_' . $user['id'], $record]);
                error_log('Production Cloud: password reset email could not be handed to the mail server.');
            }
        }
    }
    $_SESSION['reset_notice'] = PASSWORD_RESET_NOTICE;
    redirect(['page' => 'forgot']);
}
function reset_claim_user(bool $lock = false): ?array {
    $claim = $_SESSION['password_reset_claim'] ?? null;
    if (!is_array($claim) || !is_string($claim['hash'] ?? null) || !preg_match('/^[1-9][0-9]{0,19}$/D', (string)($claim['user'] ?? ''))) return null;
    $suffix = $lock ? ' FOR UPDATE' : '';
    $user = one('SELECT * FROM users WHERE id = ? AND active = 1' . $suffix, [$claim['user']]);
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?' . $suffix, ['password_reset_' . $claim['user']]);
    $record = json_decode($row['setting_value'] ?? '', true);
    if (!$user || portal_user_managed((int)$user['id']) || !is_array($record) || !is_string($record['hash'] ?? null) || !is_string($record['auth'] ?? null) || (int)($record['expires'] ?? 0) <= time() || !hash_equals($record['hash'], $claim['hash']) || !hash_equals($record['auth'], hash('sha256', $user['password_hash']))) return null;
    return $user;
}
function complete_password_reset(): void {
    if (portal_accounts_locked()) throw new InvalidArgumentException('Passwörter werden bei gekoppeltem SSO im Produktionsportal verwaltet.');
    $password = (string)($_POST['password'] ?? ''); password_validate($password);
    if ($password !== (string)($_POST['password_confirmation'] ?? '')) throw new InvalidArgumentException('Die neuen Passwörter stimmen nicht überein.');
    $hash = password_hash($password, PASSWORD_DEFAULT);
    db()->beginTransaction();
    try {
        $user = reset_claim_user(true);
        if (!$user) throw new InvalidArgumentException('Der Link ist ungültig oder abgelaufen. Bitte fordere einen neuen an.');
        query('UPDATE users SET password_hash = ?, must_change_password = 0 WHERE id = ?', [$hash, $user['id']]);
        reset_revoke_user((int)$user['id']);
        remember_revoke_user((int)$user['id']);
        db()->commit();
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
    remember_forget(); $_SESSION = [];
    session_regenerate_id(true); $_SESSION['csrf'] = bin2hex(random_bytes(32));
    $_SESSION['password_reset_done'] = true;
    redirect(['page' => 'login']);
}
