<?php
declare(strict_types=1);
// Disposable MariaDB only, with no external portal requests.
function run_portal_account_checks(): void {
    $c = ['portal_url' => 'https://portal.example.invalid/index.php', 'client_id' => str_repeat('a',64), 'key' => str_repeat('b',64), 'enabled' => true, 'use_branding' => false];
    $ids = [];
    try {
        setting_write('portal_connection', json_encode($c));
        $identity = ['iss' => $c['portal_url'], 'sub' => 'portal-test-1', 'name' => 'Alex Admin', 'email' => 'user0@example.invalid'];
        $user = portal_local_user($c, $identity); $ids[] = (int)$user['id'];
        ob_start(); render_account($user); $accountHtml = ob_get_clean();
        verify(str_contains($accountHtml, 'Dein Passwort verwaltest du im Produktionsportal.') && !str_contains($accountHtml, 'name="current_password"'), 'Managed portal account cannot edit a local password');
        verify($user['role'] === 'freelancer' && (int)$user['must_change_password'] === 0 && $user['password_hash'] === '!', 'New portal accounts have read-only role and no local password');
        verify((int)$user['id'] !== 1 && $user['email'] !== 'user0@example.invalid', 'Portal never merges accounts by supplied email or name');
        denied(fn() => production(1, $user), 403, 'New portal account has no production access');
        $again = portal_local_user($c, array_replace($identity, ['name' => 'Updated Portal Name']));
        verify($again['id'] === $user['id'] && $again['name'] === 'Updated Portal Name', 'Repeated login reuses identity and updates managed display name');
        query("UPDATE users SET role = 'member' WHERE id = ?", [$user['id']]);
        verify(portal_local_user($c, $identity)['role'] === 'member', 'Portal sign-in preserves locally assigned role');
        query('UPDATE users SET active = 0 WHERE id = ?', [$user['id']]);
        try { portal_local_user($c, $identity); verify(false,'Disabled portal user rejected'); } catch (InvalidArgumentException $e) { verify(true,'Disabled portal user is not reactivated by login'); }
        try { portal_local_user($c, array_replace($identity,['iss'=>'https://foreign.invalid/index.php'])); verify(false,'Foreign issuer rejected'); } catch (InvalidArgumentException $e) { verify(true,'Foreign portal issuer cannot provision user'); }
        setting_write(portal_identity_key($c, 'existing-admin'), json_encode(['id'=>1,'email'=>'user0@example.invalid','sub'=>'existing-admin']));
        $admin = one('SELECT * FROM users WHERE id = 1');
        $mapped = portal_local_user($c, ['iss'=>$c['portal_url'],'sub'=>'existing-admin','name'=>'Do not overwrite local name']);
        verify($mapped === $admin && !portal_user_managed(1), 'Explicit mapping retains existing account data and administrator role');
        verify(!array_key_exists('portal_connection', settings()) && !array_filter(array_keys(settings()),fn($key)=>str_starts_with($key,'portal_')), 'Private coupling key and identity mappings never enter public settings');
        $changed = $c; $changed['key'] = str_repeat('c',64); setting_write('portal_connection',json_encode($changed));
        try { portal_local_user($c, ['iss'=>$c['portal_url'],'sub'=>'stale']); verify(false,'Stale connection rejected'); } catch (InvalidArgumentException $e) { verify(true,'Changed connection blocks stale callbacks before provisioning'); }
    } finally {
        query("DELETE FROM settings WHERE setting_key LIKE 'portal!_%' ESCAPE '!'");
        foreach($ids as $id) query('DELETE FROM users WHERE id = ?',[$id]);
    }
}
