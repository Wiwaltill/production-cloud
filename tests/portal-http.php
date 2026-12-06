<?php
declare(strict_types=1);
function run_portal_http_checks(callable $request, callable $token, array &$cookies): void {
    $adminCookies = $cookies;
    $c = ['portal_url'=>'https://portal.example.invalid/index.php','client_id'=>str_repeat('a',64),'key'=>str_repeat('b',64),'enabled'=>true,'use_branding'=>false];
    $https = ['X-Test-Https: 1'];
    try {
        setting_write('portal_connection',json_encode($c));
        verify(portal_sso_callback_url() === settings()['public_url'] . '/portal-login.php' && parse_url(portal_sso_callback_url(), PHP_URL_QUERY) === null, 'Callback matches portal contract: real PHP endpoint with no query parameters');
        $cookies = [];
        $r = $request('/index.php',null,null,false,$https);
        verify(str_contains($r['body'],'href="/portal-login.php"') && str_contains($r['body'],'Mit Produktionsportal anmelden') && !str_contains($r['body'],$c['key']), 'HTTPS login offers SSO without exposing coupling key');
        $r = $request('/portal-login.php',null,null,false,$https);
        $location = ''; foreach($r['headers'] as $header) if(str_starts_with($header,'Location: '))$location=substr($header,10);
        parse_str(parse_url($location,PHP_URL_QUERY) ?: '',$auth);
        verify($r['status']===303 && str_starts_with($location,$c['portal_url'].'?') && portal_sso_token($auth['state']??null) && portal_sso_token($auth['challenge']??null) && !str_contains($location,$c['key']) && !isset($auth['verifier']), 'Browser receives state and challenge but never key or verifier');
        $r = $request('/portal-login.php?state='.str_repeat('d',64).'&code='.str_repeat('c',64),null,null,false,$https);
        verify($r['status']===303 && in_array('Referrer-Policy: no-referrer',$r['headers'],true), 'Invalid callback strips code through redirect and blocks referrers');
        $r = $request('/index.php',null,null,false,$https);
        verify(str_contains($r['body'],'abgelaufen oder ungültig') && str_contains($r['body'],'Willkommen zurück'), 'Invalid callback stays logged out and explains retry');
        $r = $request('/portal-login.php?state='.($auth['state']??'').'&code='.str_repeat('c',64),null,null,false,$https);
        $r = $request('/index.php',null,null,false,$https);
        verify(str_contains($r['body'],'Willkommen zurück'), 'Consumed pending login cannot be reused');
        $r = $request('/portal-login.php',null,null,false,['X-Forwarded-Proto: https']);
        verify($r['status']===303 && in_array('Location: /index.php?page=login',$r['headers'],true), 'Forwarded header cannot enable SSO on plaintext HTTP');
        $r = $request('/portal-login.php', [], null, false, $https);
        verify($r['status'] === 405, 'Dedicated callback rejects POST without dispatching application actions');
        $cookies = $adminCookies;
        $r = $request('/index.php?page=settings',null,null,false,$https); $csrf=$token($r['body']);
        verify(str_contains($r['body'],'Single Sign-on') && !str_contains($r['body'],'value="'.$c['key'].'"'), 'Administrator sees coupling controls but never stored key');
        $r = $request('/index.php?page=settings',['action'=>'portal_save','csrf'=>$csrf,'portal_url'=>$c['portal_url'],'client_id'=>$c['client_id'],'portal_key'=>''],null,false,$https);
        verify($r['status']===303 && portal_sso_config()['key']===$c['key'] && !portal_sso_config()['enabled'], 'Administrator can disable SSO and retain key without portal contact');
    } finally {query("DELETE FROM settings WHERE setting_key LIKE 'portal!_%' ESCAPE '!'");$cookies=$adminCookies;}
}
