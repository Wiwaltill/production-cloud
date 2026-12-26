<?php
declare(strict_types=1);
require_once __DIR__.'/portal-pairing/Wizard.php';

$pairOld=portal_sso_config();$pairBase=substr(portal_sso_callback_url(),0,-strlen('/portal-login'));
PortalSuitePairing\Wizard::handle([
 'admin'=>($user['role']??'')==='admin' && empty($user['must_change_password']),'actor'=>(string)($user['id']??''),'csrf'=>$_SESSION['csrf'],'csrf_name'=>'csrf',
 'application'=>'production-cloud','name'=>'Production Cloud','start'=>$pairBase.'/','callback'=>portal_sso_callback_url(),
 'return'=>url(['page'=>'settings']),'return_absolute'=>$pairBase.'/index.php?page=settings','team'=>url(['page'=>'team']),'script'=>'assets/portal-pairing.js',
 'current'=>$pairOld?['issuer'=>$pairOld['portal_url'],'client_id'=>$pairOld['client_id'],'key'=>$pairOld['key']]:null,
 'save'=>static function(array $c):void{portal_sso_save(['portal_url'=>$c['issuer'],'client_id'=>$c['client_id'],'portal_key'=>$c['key'],'portal_branding'=>'1']);
  try{portal_account_sync(portal_sso_config(),true);}catch(Throwable){/* The inactive connection is saved; admin can explicitly retry the import. */}}
]);
