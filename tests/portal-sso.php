<?php
declare(strict_types=1);
// Disposable MariaDB only, with no external portal requests.
function run_portal_account_checks(): void {
    $c = ['portal_url' => 'https://portal.example.invalid/index.php', 'client_id' => str_repeat('a',64), 'key' => str_repeat('b',64), 'enabled' => true, 'use_branding' => false];
    $ids = [];
    try {
        $inactive=array_replace($c,['enabled'=>false]);
        setting_write('portal_connection',json_encode($inactive));
        $setupIdentity=['iss'=>$c['portal_url'],'sub'=>'setup-fixture','name'=>'Setup Member','username'=>'setup.member'];
        try{portal_local_user($inactive,$setupIdentity);verify(false,'Inactive SSO must not accept normal provisioning');}catch(InvalidArgumentException $e){verify(true,'Inactive SSO still rejects normal login provisioning');}
        $prepared=portal_local_user($inactive,$setupIdentity,true);$ids[]=(int)$prepared['id'];
        verify($prepared['role']==='freelancer'&&$prepared['password_hash']==='!'&&!portal_sso_config()['enabled'],'Admin setup import creates minimal accounts while login remains disabled');
        setting_write('portal_connection', json_encode($c));
        try{login_action();verify(false,'Enabled SSO must reject local password login');}catch(InvalidArgumentException $e){verify(str_contains($e->getMessage(),'Produktionsportal'),'Enabled SSO rejects local login before password verification');}
        $identity = ['iss' => $c['portal_url'], 'sub' => 'portal-test-1', 'name' => 'Alex Admin', 'email' => 'user0@example.invalid', 'username'=>'alex.portal'];
        $user = portal_local_user($c, $identity); $ids[] = (int)$user['id'];
        ob_start(); render_account($user); $accountHtml = ob_get_clean();
        verify(str_contains($accountHtml, 'Profil im Produktionsportal verwalten') && !str_contains($accountHtml, 'name="current_password"'), 'Managed portal account cannot edit a local password');
        verify($user['role'] === 'freelancer' && (int)$user['must_change_password'] === 0 && $user['password_hash'] === '!', 'New portal accounts have read-only role and no local password');
        verify((int)$user['id'] !== 1 && $user['email'] !== 'user0@example.invalid', 'Portal never merges accounts by supplied email or name');
        denied(fn() => production(1, $user), 403, 'New portal account has no production access');
        $again = portal_local_user($c, array_replace($identity, ['name' => 'Updated Portal Name']));
        verify(portal_account_label($again) === 'alex.portal', 'Portal username is displayed instead of the synthetic local email');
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
        verify(portal_user_connected(1)&&portal_user_connected((int)$user['id'])&&!portal_user_connected(2),'Connected account filtering includes explicit mappings and excludes unrelated local accounts');
        verify(!array_key_exists('portal_connection', settings()) && !array_filter(array_keys(settings()),fn($key)=>str_starts_with($key,'portal_')), 'Private coupling key and identity mappings never enter public settings');

        try { portal_role_update($admin,1,'member'); verify(false,'Last administrator protected'); } catch(InvalidArgumentException $e){verify(true,'Role change cannot remove last active administrator');}
        portal_role_update($admin,(int)$user['id'],'admin');
        query('UPDATE users SET active = 1 WHERE id = ?',[$user['id']]);
        try{portal_role_update($admin,1,'member');verify(false,'Self administrator protected');}catch(InvalidArgumentException $e){verify(one('SELECT role FROM users WHERE id = 1')['role']==='admin','Signed-in administrator cannot remove their own administrator access');}
        query("UPDATE users SET role='admin' WHERE id=1");
        $before = settings(); $_SERVER['HTTPS']='on';
        $branded=array_replace($c,['use_branding'=>true,'branding'=>['company_name'=>'Portal Company','primary_color'=>'#f3941e','header_color'=>'#213d4c','logo_key'=>'']]);
        setting_write('portal_connection',json_encode($branded));
        foreach(['portal','off','local'] as $mode){
            $input=['portal_colors'=>$mode,'portal_logo_source'=>'app','company_name'=>'Must not overwrite','accent'=>'#123456','header_color'=>'#345678'];
            portal_design_save($input);$display=portal_display_settings(settings());
            verify($display['company_name']==='Portal Company' && settings()['company_name']===$before['company_name'],'Portal company name stays central and local company is retained');
            verify($display['accent']===match($mode){'portal'=>'#f3941e','off'=>'#0d6efd','local'=>'#123456'},'Portal color mode applied: '.$mode);
            verify(str_contains(portal_header_logo(),'production-cloud.svg'),'Explicit app-logo choice survives portal branding');
        }
        verify(settings()['logo']===$before['logo'],'Logo-source selection retains existing uploaded logo');
        query('UPDATE settings SET setting_value=? WHERE setting_key=?',[$before['accent'],'accent']);query('UPDATE settings SET setting_value=? WHERE setting_key=?',[$before['header_color'],'header_color']);
        unset($_SERVER['HTTPS']);
        $changed = $c; $changed['key'] = str_repeat('c',64); setting_write('portal_connection',json_encode($changed));
        try { portal_local_user($c, ['iss'=>$c['portal_url'],'sub'=>'stale-setup'],true); verify(false,'Stale setup import rejected'); } catch (InvalidArgumentException $e) { verify(true,'Setup import also rejects changed connections'); }
        try { portal_local_user($c, ['iss'=>$c['portal_url'],'sub'=>'stale']); verify(false,'Stale connection rejected'); } catch (InvalidArgumentException $e) { verify(true,'Changed connection blocks stale callbacks before provisioning'); }
    } finally {
        query("UPDATE users SET role='admin' WHERE id=1");
        unset($_SERVER['HTTPS']);
        query("DELETE FROM settings WHERE setting_key LIKE 'portal!_%' ESCAPE '!'");
        foreach($ids as $id) query('DELETE FROM users WHERE id = ?',[$id]);
    }
}
