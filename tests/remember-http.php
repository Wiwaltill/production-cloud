<?php
declare(strict_types=1);

function run_remember_checks(callable $request, callable $token, array &$cookies): void {
    $login = function (bool $remember = true) use ($request, $token, &$cookies): array {
        $cookies = [];
        $r = $request('/index.php'); $csrf = $token($r['body']);
        verify(str_contains($r['body'], 'Angemeldet bleiben (30 Tage)'), 'Login offers optional persistent login');
        $form = ['action' => 'login', 'csrf' => $csrf, 'email' => 'user3@example.invalid', 'password' => 'test-password-only'];
        if ($remember) $form['remember'] = '1';
        $r = $request('/index.php', $form);
        verify($r['status'] === 303, 'Persistent login credentials accepted');
        return $r;
    };
    $keyFor = fn(string $cookie) => 'remember_' . explode(':', urldecode($cookie))[0] . '_' . explode(':', urldecode($cookie))[1];
    $savedHash = one('SELECT password_hash FROM users WHERE id = 4')['password_hash'];
    $login(false);
    verify(empty($cookies[REMEMBER_COOKIE]), 'Normal login does not leave a persistent token');
    $cookies = []; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück'), 'Normal login does not survive losing session cookie');
    $r = $login(); $deviceA = $cookies[REMEMBER_COOKIE]; $keyA = $keyFor($deviceA);
    $headers = implode(' ', $r['headers']);
    verify(str_contains($headers, REMEMBER_COOKIE . '=') && stripos($headers, 'HttpOnly') !== false && stripos($headers, 'SameSite=Lax') !== false && stripos($headers, 'expires=') !== false, 'Persistent cookie has expiry HttpOnly and SameSite');
    $record = one('SELECT setting_value FROM settings WHERE setting_key = ?', [$keyA]);
    $secret = explode(':', urldecode($deviceA))[2];
    verify(!str_contains($record['setting_value'], $secret) && !array_key_exists($keyA, settings()), 'Only token hash is stored and excluded from public settings');
    $sessionBefore = $cookies['production_cloud'];
    $cookies = [REMEMBER_COOKIE => $deviceA]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Produktionen im Blick.') && $cookies['production_cloud'] !== $sessionBefore, 'Remember token restores authentication with a fresh session');
    $badToken = substr($deviceA, 0, -1) . (substr($deviceA, -1) === 'a' ? 'b' : 'a');
    $cookies = [REMEMBER_COOKIE => $badToken]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück') && one('SELECT setting_key FROM settings WHERE setting_key = ?', [$keyA]) !== null, 'Tampered secret cannot log in or revoke the genuine device token');
    $cookies = [REMEMBER_COOKIE => 'malformed']; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück') && empty($cookies[REMEMBER_COOKIE]), 'Malformed remember cookie is rejected and cleared');
    $login(); $deviceB = $cookies[REMEMBER_COOKIE]; $keyB = $keyFor($deviceB);
    $r = $request('/index.php'); $csrf = $token($r['body']);
    $request('/index.php', ['action' => 'logout', 'csrf' => $csrf]);
    verify(!one('SELECT setting_key FROM settings WHERE setting_key = ?', [$keyB]) && one('SELECT setting_key FROM settings WHERE setting_key = ?', [$keyA]) !== null, 'Logout revokes only the current remembered device');
    $cookies = [REMEMBER_COOKIE => $deviceB]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück'), 'Logged-out cookie cannot restore authentication');
    $cookies = [REMEMBER_COOKIE => $deviceA]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Produktionen im Blick.'), 'Other remembered device survives logout');
    $csrf = $token($r['body']);
    $request('/index.php', ['action' => 'password', 'csrf' => $csrf, 'current_password' => 'test-password-only', 'password' => 'changed-test-password-only', 'password_confirmation' => 'changed-test-password-only']);
    verify(!one('SELECT setting_key FROM settings WHERE setting_key = ?', [$keyA]), 'Password change revokes remembered devices');
    $cookies = [REMEMBER_COOKIE => $deviceA]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück'), 'Old cookie cannot survive password change');
    query('UPDATE users SET password_hash = ? WHERE id = 4', [$savedHash]);
    $login(); $expired = $cookies[REMEMBER_COOKIE]; $key = $keyFor($expired);
    $record = json_decode(one('SELECT setting_value FROM settings WHERE setting_key = ?', [$key])['setting_value'], true);
    $record['expires'] = time() - 1;
    query('UPDATE settings SET setting_value = ? WHERE setting_key = ?', [json_encode($record), $key]);
    $cookies = [REMEMBER_COOKIE => $expired]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück') && !one('SELECT setting_key FROM settings WHERE setting_key = ?', [$key]), 'Expired token is rejected and removed');
    $login(); $disabled = $cookies[REMEMBER_COOKIE];
    query('UPDATE users SET active = 0 WHERE id = 4');
    $cookies = [REMEMBER_COOKIE => $disabled]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück'), 'Inactive accounts cannot restore persistent login');
    query('UPDATE users SET active = 1 WHERE id = 4');
    $login(); $resetCookie = $cookies[REMEMBER_COOKIE];
    query('UPDATE users SET password_hash = ? WHERE id = 4', [password_hash('reset-test-password-only', PASSWORD_DEFAULT)]);
    $cookies = [REMEMBER_COOKIE => $resetCookie]; $r = $request('/index.php');
    verify(str_contains($r['body'], 'Willkommen zurück'), 'Password fingerprint invalidates tokens even after an external reset');
    query('UPDATE users SET password_hash = ? WHERE id = 4', [$savedHash]);
    // Leave the caller authenticated as the admin used by the remaining HTTP suite.
    $cookies = []; $r = $request('/index.php');
    $request('/index.php', ['action' => 'login', 'csrf' => $token($r['body']), 'email' => 'user0@example.invalid', 'password' => 'test-password-only']);
}
