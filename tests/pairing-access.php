<?php
declare(strict_types=1);
// Isolated adapter authorization fixture; no database, saved configuration or network.
function portal_sso_config(): ?array{return null;}
function portal_sso_callback_url(): string{return 'https://cloud.example.org/portal-login';}
function url(array $params=[]): string{return '/index.php?'.http_build_query($params);}
$_SESSION=['csrf'=>str_repeat('a',64)];$_POST=[];$_GET=[];$_SERVER['REQUEST_METHOD']='GET';
foreach([['admin',1,false],['member',0,false],['admin',0,true]] as [$role,$temporary,$allowed]){
    $user=['id'=>1,'role'=>$role,'must_change_password'=>$temporary];
    require __DIR__.'/../app/portal-pairing-adapter.php';
    ob_start();PortalSuitePairing\Wizard::render();$html=ob_get_clean();
    if(str_contains($html,'data-portal-pairing')!==$allowed)throw new RuntimeException('Setup bypassed an existing account restriction.');
}
echo "PASS pairing is available only to admins after mandatory password replacement\n";
