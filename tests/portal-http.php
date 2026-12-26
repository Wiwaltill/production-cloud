<?php
declare(strict_types=1);
function run_portal_http_checks(callable $request, callable $token, array &$cookies): void {
    $adminCookies = $cookies;
    $c = ['portal_url'=>'https://portal.example.invalid/index.php','client_id'=>str_repeat('a',64),'key'=>str_repeat('b',64),'enabled'=>true,'use_branding'=>false];
    $https = ['X-Test-Https: 1'];
    try {
        setting_write('portal_connection',json_encode($c));
        verify(portal_sso_callback_url() === settings()['public_url'] . '/portal-login' && parse_url(portal_sso_callback_url(), PHP_URL_QUERY) === null, 'Callback matches portal contract: extensionless route with no query parameters');
        $cookies = [];
        $r = $request('/index.php',null,null,false,$https);
        verify($r['status']===303 && in_array('Location: /portal-login',$r['headers'],true),'Enabled SSO is the default sign-in route');
        $r = $request('/index.php?page=login&local=1',null,null,false,$https);
        verify($r['status']===303 && in_array('Location: /portal-login',$r['headers'],true),'local=1 cannot bypass active SSO');
        $r = $request('/portal-login',null,null,false,$https);
        verify($r['status']===303 && !str_contains(implode(' ', $r['headers']),$c['key']),'Unavailable portal returns safely without exposing credentials');
        $r = $request('/index.php?page=login',null,null,false,$https);
        verify(str_contains($r['body'],'Mit Produktionsportal anmelden') && !str_contains($r['body'],'name="password"'),'Portal failure offers retry without a local password form');
        $r = $request('/portal-login',['SAMLResponse'=>'invalid','RelayState'=>str_repeat('d',64),'portal_saml_bridge'=>'1'],null,false,$https);
        verify($r['status']===303,'Unsolicited SAML POST is rejected without opening a session');
        $r = $request('/index.php?page=login',null,null,false,$https);
        verify(str_contains($r['body'],'abgelaufen oder ungültig') && !str_contains($r['body'],'name="password"'),'Invalid SAML stays logged out and explains retry');
        $r = $request('/portal-login',null,null,false,['X-Forwarded-Proto: https']);
        verify($r['status']===303 && in_array('Location: /index.php?page=login',$r['headers'],true),'Forwarded header cannot enable plaintext SSO');
        // Existing account-management guards remain testable with pairing saved but disabled.
        $c['enabled']=false;setting_write('portal_connection',json_encode($c));
        $cookies = $adminCookies;
        $r = $request('/index.php?page=settings',null,null,false,$https); $csrf=$token($r['body']);
        verify(str_contains($r['body'],'Single Sign-on') && !str_contains($r['body'],'value="'.$c['key'].'"'), 'Administrator sees coupling controls but never stored key');

        $profile=$request('/index.php?page=account',null,null,false,$https);
        verify(str_contains($profile['body'],'Profil im Produktionsportal verwalten') && !str_contains($profile['body'],'name="current_password"') && !str_contains($profile['body'],'name="avatar"'),'Pairing makes all local profiles read-only');
        $beforeUsers=all('SELECT * FROM users ORDER BY id');
        foreach(['user_create','user_update','user_reset','avatar_remove','password'] as $action){
            $result=$request('/index.php?page=settings',['action'=>$action,'csrf'=>$csrf,'user_id'=>2,'role'=>'admin','active'=>'1'],null,false,$https);
            verify($result['status']===422,'Coupled account management rejects forged action: '.$action);
        }
        verify(all('SELECT * FROM users ORDER BY id')===$beforeUsers,'Rejected account edits leave data unchanged');
        setting_write('portal_sync_state',json_encode(['connection'=>portal_sso_fingerprint($c),'checked'=>time(),'ok'=>true]));
        setting_write(portal_identity_key($c,'http-admin'),json_encode(['id'=>1,'email'=>one('SELECT email FROM users WHERE id=1')['email'],'sub'=>'http-admin']));
        $team=$request('/index.php?page=users',null,null,false,$https);
        verify(str_contains($team['body'],'name="action" value="portal_role"')&&!str_contains($team['body'],'name="action" value="user_create"')&&!str_contains($team['body'],'name="action" value="user_update"'),'Coupled team offers roles including own administrator without local account editors');
        $r = $request('/index.php?page=users',['action'=>'portal_role','csrf'=>$csrf,'user_id'=>1,'role'=>'member'],null,false,$https);
        verify($r['status']===422 && one('SELECT role FROM users WHERE id=1')['role']==='admin','HTTP role change protects last administrator');
        $r = $request('/index.php?page=settings',['action'=>'portal_save','csrf'=>$csrf,'portal_url'=>$c['portal_url'],'client_id'=>$c['client_id'],'portal_key'=>''],null,false,$https);
        verify($r['status']===303 && portal_sso_config()['key']===$c['key'] && !portal_sso_config()['enabled'], 'Administrator can disable SSO and retain key without portal contact');
        // An independent device logs out; preserve the suite's original admin session.
        $cookies=[];
        $login=$request('/index.php?page=login',null,null,false,$https);
        $r=$request('/index.php',['action'=>'login','csrf'=>$token($login['body']),'email'=>'user0@example.invalid','password'=>'test-password-only'],null,false,$https);
        verify($r['status']===303,'Independent local device signs in before logout regression');
        $account=$request('/index.php?page=account',null,null,false,$https);
        $r=$request('/index.php',['action'=>'logout','csrf'=>$token($account['body'])],null,false,$https);
        verify($r['status']===303 && in_array('Location: /index.php?page=login',$r['headers'],true),'Logout ends at same-origin login instead of a SAML redirect chain');
        $login=$request('/index.php?page=login',null,null,false,$https);
        verify($login['status']===200 && str_contains($login['body'],'Du bist abgemeldet.') && str_contains($login['body'],'data-login-again') && !str_contains($login['body'],'data-logout-everywhere') && !str_contains($login['body'],'name="password"'),'Standalone logout confirms success and offers explicit local sign-in');
        $c['enabled']=true;setting_write('portal_connection',json_encode($c));
        foreach(['/index.php?page=login','/index.php?page=account'] as $path){
            $r=$request($path,null,null,false,$https);
            verify($r['status']===200 && str_contains($r['body'],'Du bist abgemeldet.') && str_contains($r['body'],'Erneut anmelden') && str_contains($r['body'],'Überall abmelden') && str_contains($r['body'],'page=logout') && !str_contains($r['body'],'name="password"'),'Signed-out device stays logged out with active SSO, without local bypass');
        }
        $r=$request('/portal-login',null,null,false,$https);
        verify($r['status']===303,'Explicit portal sign-in restarts authentication after logout');
        $request('/index.php?page=login',null,null,false,$https); // consume the expected unavailable-fixture-portal error
        $r=$request('/index.php',null,null,false,$https);
        verify($r['status']===303 && in_array('Location: /portal-login',$r['headers'],true),'Explicit sign-in clears signed-out state and restores normal SSO entry');
    } finally {query("DELETE FROM settings WHERE setting_key LIKE 'portal!_%' ESCAPE '!'");$cookies=$adminCookies;}
}
