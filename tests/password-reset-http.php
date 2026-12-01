<?php
declare(strict_types=1);

function run_password_reset_checks(callable $request, callable $token, array &$cookies, string $outbox, string $base): void {
    $savedHash = one('SELECT password_hash FROM users WHERE id = 4')['password_hash'];
    $adminCookies = $cookies;
    // Existing installs without a URL migrate on an authenticated admin visit.
    query('DELETE FROM settings WHERE setting_key = ?', ['public_url']);
    $cookies = [];
    $request('/index.php', null, null, false, ['Host: attacker.invalid', 'X-Forwarded-Host: forwarded.invalid']);
    verify(!one('SELECT setting_key FROM settings WHERE setting_key = ?', ['public_url']), 'Anonymous requests cannot pin an instance URL');
    $cookies = $adminCookies;
    $r = $request('/index.php', null, null, false, ['X-Forwarded-Host: forwarded.invalid', 'Forwarded: host=forwarded.invalid']);
    $csrf = $token($r['body']);
    $expectedUrl = 'https://' . substr($base, strlen('http://'));
    verify(settings()['public_url'] === $expectedUrl, 'Existing installation automatically pins its URL on an admin visit and ignores forwarded headers');
    $r = $request('/index.php?page=settings');
    verify(!str_contains($r['body'], 'name="public_url"') && str_contains($r['body'], 'name="mail_from"'), 'Settings offer only the sender address without a public URL field');
    $settings = ['action' => 'mail_settings', 'csrf' => $csrf, 'mail_from' => 'cloud@example.invalid'];
    $r = $request('/index.php?page=settings', $settings + ['public_url' => 'https://attacker.invalid']);
    verify($r['status'] === 303 && settings()['public_url'] === $expectedUrl, 'Legacy URL form inputs cannot replace the pinned instance address');
    $request('/index.php', null, null, false, ['Host: attacker.invalid']);
    verify(settings()['public_url'] === $expectedUrl, 'Subsequent Host headers cannot overwrite the pinned address');
    // Preserve a previously configured, valid URL when updating existing installs.
    query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', ['https://cloud.example.invalid', 'public_url']);
    $request('/index.php');
    verify(settings()['public_url'] === 'https://cloud.example.invalid', 'Existing configured instance URL survives automatic detection');
    query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [$expectedUrl, 'public_url']);
    $r = $request('/index.php?page=settings', array_replace($settings, ['mail_from' => "cloud@example.invalid\r\nBcc: other@example.invalid"]));
    verify($r['status'] === 422, 'Mail sender rejects header injection');
    $r = $request('/index.php?page=settings', $settings);
    verify($r['status'] === 303 && reset_mail_ready(), 'Admin can configure reset mail without a schema migration');
    $cookies = []; $r = $request('/index.php'); $csrf = $token($r['body']);
    verify(str_contains($r['body'], 'Passwort vergessen?'), 'Login links to password recovery');
    $request('/index.php', ['action' => 'login', 'csrf' => $csrf, 'email' => 'user3@example.invalid', 'password' => 'test-password-only', 'remember' => 1]);
    $oldCookies = $cookies;
    $r = $request('/index.php');
    $settings['csrf'] = $token($r['body']);
    $r = $request('/index.php?page=settings', $settings);
    verify($r['status'] === 403, 'Freelancers cannot configure the mail sender or trusted reset URL');
    $cookies = [];
    $mails = function () use ($outbox): array { clearstatcache(); return is_file($outbox) ? array_map(fn($line) => json_decode($line, true), file($outbox, FILE_IGNORE_NEW_LINES | FILE_SKIP_EMPTY_LINES)) : []; };
    $forgot = function (string $email) use ($request, $token): string {
        $r = $request('/index.php?page=forgot');
        $r = $request('/index.php?page=forgot', ['action' => 'password_forgot', 'csrf' => $token($r['body']), 'email' => $email]);
        verify($r['status'] === 303, 'Password recovery returns a generic redirect');
        return $request('/index.php?page=forgot')['body'];
    };
    $r = $request('/index.php?page=forgot');
    $r = $request('/index.php?page=forgot', ['action' => 'password_forgot', 'csrf' => 'invalid', 'email' => 'user3@example.invalid']);
    verify($r['status'] === 403 && count($mails()) === 0, 'Requesting reset mail requires CSRF');
    $unknown = $forgot('unknown@example.invalid');
    query('UPDATE users SET active = 0 WHERE id = 4');
    $inactive = $forgot('user3@example.invalid');
    query('UPDATE users SET active = 1 WHERE id = 4');
    verify(str_contains($unknown, PASSWORD_RESET_NOTICE) && str_contains($inactive, PASSWORD_RESET_NOTICE) && count($mails()) === 0, 'Unknown and inactive accounts get the same confirmation without mail');
    $known = $forgot('user3@example.invalid');
    verify(str_contains($known, PASSWORD_RESET_NOTICE) && count($mails()) === 1, 'Active accounts receive one captured email and the same confirmation');
    $linkFromMail = function () use ($mails, $expectedUrl): string {
        $messages = $mails();
        if (!preg_match('~' . preg_quote($expectedUrl, '~') . '/index\.php\?[^\s]+~', end($messages), $match)) throw new RuntimeException('No trusted reset link found in captured email');
        return substr($match[0], strlen($expectedUrl));
    };
    $link = $linkFromMail(); parse_str(parse_url($link, PHP_URL_QUERY), $params);
    $record = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['password_reset_4']);
    verify(!str_contains($record['setting_value'], $params['token']) && !array_key_exists('password_reset_4', settings()) && one('SELECT password_hash FROM users WHERE id = 4')['password_hash'] === $savedHash, 'Request stores only a private token hash and leaves the password unchanged');
    $badLink = str_replace($params['token'], str_repeat('0', 64), $link);
    $request($badLink); $r = $request('/index.php?page=reset');
    verify(str_contains($r['body'], 'ungültig oder abgelaufen') && !str_contains($r['body'], 'name="password"'), 'Tampered reset link cannot open a password form');
    $r = $request($link);
    verify($r['status'] === 303 && !str_contains(implode(' ', $r['headers']), $params['token']), 'Reset link is stripped from subsequent URLs without being consumed');
    $r = $request('/index.php?page=reset'); $csrf = $token($r['body']);
    verify(str_contains($r['body'], 'name="password_confirmation"') && !str_contains($r['body'], $params['token']), 'Valid link opens a CSRF-protected form without exposing its secret');
    $form = ['action' => 'password_reset', 'csrf' => $csrf, 'password' => 'recovered-test-password-only', 'password_confirmation' => 'recovered-test-password-only'];
    $r = $request('/index.php?page=reset', array_replace($form, ['csrf' => 'invalid']));
    verify($r['status'] === 403, 'Completing reset requires CSRF');
    $r = $request('/index.php?page=reset', array_replace($form, ['password_confirmation' => 'different-password-only']));
    verify($r['status'] === 422 && one('SELECT setting_value FROM settings WHERE setting_key = ?', ['password_reset_4']) !== null, 'Validation failure does not consume the reset link');
    $r = $request('/index.php?page=reset', $form);
    verify($r['status'] === 303 && password_verify('recovered-test-password-only', one('SELECT password_hash FROM users WHERE id = 4')['password_hash']) && !one('SELECT setting_key FROM settings WHERE setting_key = ?', ['password_reset_4']), 'Reset updates password and atomically consumes the link');
    verify(!one("SELECT setting_key FROM settings WHERE setting_key LIKE 'remember!_4!_%' ESCAPE '!'"), 'Recovery revokes remembered device credentials');
    $r = $request('/index.php'); verify(str_contains($r['body'], 'Passwort gespeichert') && str_contains($r['body'], 'Willkommen zurück'), 'Recovery confirms success and requires a fresh login');
    $cookies = $oldCookies; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück'), 'Recovery invalidates pre-existing sessions and remember cookies');
    $request($link); $r = $request('/index.php?page=reset');
    verify(str_contains($r['body'], 'ungültig oder abgelaufen'), 'Consumed link cannot be reused');
    // Reset only the disposable fixture's recovery throttles to exercise expiry and delivery limits.
    $clearLimits = function (): void {
        foreach (['reset-ip:127.0.0.1', 'reset-email:user3@example.invalid'] as $value) query('DELETE FROM login_attempts WHERE fingerprint = ?', [hash('sha256', $value)]);
    };
    $clearLimits(); $forgot('user3@example.invalid'); $expiredLink = $linkFromMail();
    $record = json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?', ['password_reset_4'])['setting_value'], true);
    $record['expires'] = time() - 1;
    query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [json_encode($record), 'password_reset_4']);
    $request($expiredLink); $r = $request('/index.php?page=reset');
    verify(str_contains($r['body'], 'ungültig oder abgelaufen'), 'Expired recovery links cannot open a password form');
    $clearLimits(); $before = count($mails());
    for ($i = 0; $i < 4; $i++) $notice = $forgot('user3@example.invalid');
    verify(count($mails()) === $before + 3 && str_contains($notice, PASSWORD_RESET_NOTICE), 'Recovery email throttling limits delivery without revealing account existence');
    $lastLink = $linkFromMail();
    query('UPDATE users SET password_hash = ? WHERE id = 4', [$savedHash]);
    $request($lastLink); $r = $request('/index.php?page=reset');
    verify(str_contains($r['body'], 'ungültig oder abgelaufen'), 'External password changes invalidate outstanding recovery links');
    reset_revoke_user(4); $clearLimits();
    $cookies = $adminCookies;
}
