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
        verify(str_contains($r['body'],'href="/portal-login"') && str_contains($r['body'],'Mit Produktionsportal anmelden') && !str_contains($r['body'],$c['key']), 'HTTPS login offers SSO without exposing coupling key');
        $r = $request('/portal-login',null,null,false,$https);
        $location = ''; foreach($r['headers'] as $header) if(str_starts_with($header,'Location: '))$location=substr($header,10);
        parse_str(parse_url($location,PHP_URL_QUERY) ?: '',$auth);
        verify($r['status']===303 && str_starts_with($location,$c['portal_url'].'?') && portal_sso_token($auth['state']??null) && portal_sso_token($auth['challenge']??null) && !str_contains($location,$c['key']) && !isset($auth['verifier']), 'Browser receives state and challenge but never key or verifier');
        $r = $request('/portal-login?state='.str_repeat('d',64).'&code='.str_repeat('c',64),null,null,false,$https);
        verify($r['status']===303 && in_array('Referrer-Policy: no-referrer',$r['headers'],true), 'Invalid callback strips code through redirect and blocks referrers');
        $r = $request('/index.php',null,null,false,$https);
        verify(str_contains($r['body'],'abgelaufen oder ungültig') && str_contains($r['body'],'Willkommen zurück'), 'Invalid callback stays logged out and explains retry');
        $r = $request('/portal-login?state='.($auth['state']??'').'&code='.str_repeat('c',64),null,null,false,$https);
        $r = $request('/index.php',null,null,false,$https);
        verify(str_contains($r['body'],'Willkommen zurück'), 'Consumed pending login cannot be reused');
        $r = $request('/portal-login',null,null,false,['X-Forwarded-Proto: https']);
        verify($r['status']===303 && in_array('Location: /index.php?page=login&local=1',$r['headers'],true), 'Forwarded header cannot enable SSO on plaintext HTTP');
        $r = $request('/portal-login', [], null, false, $https);
        verify($r['status'] === 405, 'Dedicated callback rejects POST without dispatching application actions');
        $cookies = $adminCookies;
        $r = $request('/index.php?page=settings',null,null,false,$https); $csrf=$token($r['body']);
        verify(str_contains($r['body'],'Single Sign-on') && !str_contains($r['body'],'value="'.$c['key'].'"'), 'Administrator sees coupling controls but never stored key');

        $profile=$request('/index.php?page=account',null,null,false,$https);
        verify(str_contains($profile['body'],'schreibgeschützt') && !str_contains($profile['body'],'name="current_password"') && !str_contains($profile['body'],'name="avatar"'),'Pairing makes all local profiles read-only');
        $beforeUsers=all('SELECT * FROM users ORDER BY id');
        foreach(['user_create','user_update','user_reset','avatar_remove','password'] as $action){
            $result=$request('/index.php?page=settings',['action'=>$action,'csrf'=>$csrf,'user_id'=>2,'role'=>'admin','active'=>'1'],null,false,$https);
            verify($result['status']===422,'Coupled account management rejects forged action: '.$action);
        }
        verify(all('SELECT * FROM users ORDER BY id')===$beforeUsers,'Rejected account edits leave data unchanged');
        setting_write('portal_sync_state',json_encode(['connection'=>portal_sso_fingerprint($c),'checked'=>time(),'ok'=>true]));
        $team=$request('/index.php?page=users',null,null,false,$https);
        verify(str_contains($team['body'],'name="action" value="portal_role"')&&!str_contains($team['body'],'name="action" value="user_create"')&&!str_contains($team['body'],'name="action" value="user_update"'),'Coupled team offers roles including own administrator without local account editors');
        $r = $request('/index.php?page=users',['action'=>'portal_role','csrf'=>$csrf,'user_id'=>1,'role'=>'member'],null,false,$https);
        verify($r['status']===422 && one('SELECT role FROM users WHERE id=1')['role']==='admin','HTTP role change protects last administrator');
        $r = $request('/index.php',null,null,false,$https);
        verify(str_contains($r['body'],'target="_blank" rel="noopener noreferrer"') && str_contains($r['body'],'bi-grid-3x3-gap-fill'),'Services menu uses Stromplaner icon and safe new tabs');

        $menu=$request('/index.php',null,null,false,$https);
        verify(!str_contains($menu['body'],'name="action" value="portal_services_login"')&&!str_contains($menu['body'],'Dienste aktualisieren'),'Services dropdown remains navigation-only');
        $serviceSettings=$request('/index.php?page=settings',null,null,false,$https);
        verify(str_contains($serviceSettings['body'],'Dienste-Verbindung')&&str_contains($serviceSettings['body'],'erneute Portal-Anmeldung erforderlich')&&str_contains($serviceSettings['body'],'name="action" value="portal_services_login"'),'Service recovery lives in SSO settings instead of the header menu');
        $savedCookies=$cookies;$cookies=[];
        $local=$request('/index.php?page=login&local=1',null,null,false,$https);$localCsrf=$token($local['body']);
        $request('/index.php',['action'=>'login','csrf'=>$localCsrf,'email'=>'user0@example.invalid','password'=>'test-password-only'],null,false,$https);
        $local=$request('/index.php',null,null,false,$https);$localCsrf=$token($local['body']);
        $reauth=$request('/index.php',['action'=>'portal_services_login','csrf'=>$localCsrf],null,false,$https);
        verify($reauth['status']===303&&in_array('Location: /portal-login',$reauth['headers'],true),'Services reauthentication starts a fresh SSO flow');
        $next=$request('/portal-login',null,null,false,$https);$nextLocation='';foreach($next['headers']as$header)if(str_starts_with($header,'Location: '))$nextLocation=substr($header,10);
        verify(str_starts_with($nextLocation,$c['portal_url'].'?'),'Existing local session no longer prevents a fresh portal sign-in');
        $cookies=$savedCookies;
        $r = $request('/index.php?page=settings',['action'=>'portal_save','csrf'=>$csrf,'portal_url'=>$c['portal_url'],'client_id'=>$c['client_id'],'portal_key'=>''],null,false,$https);
        verify($r['status']===303 && portal_sso_config()['key']===$c['key'] && !portal_sso_config()['enabled'], 'Administrator can disable SSO and retain key without portal contact');
    } finally {query("DELETE FROM settings WHERE setting_key LIKE 'portal!_%' ESCAPE '!'");$cookies=$adminCookies;}
}
