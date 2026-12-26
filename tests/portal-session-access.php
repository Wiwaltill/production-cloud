<?php
declare(strict_types=1);
require __DIR__.'/../app/portal-session-access.php';
function check(bool $ok,string $why):void{if(!$ok)throw new RuntimeException($why);}
$config=['portal_url'=>'https://portal.example.org/index.php','client_id'=>'service'];$_SESSION=[];$calls=0;$granted=true;
$ticket='9999999999.'.str_repeat('a',64);$reply=['issuer'=>$config['portal_url'],'client_id'=>'service','services'=>[]];
$request=static function($c,$action,$body)use(&$calls,&$reply,&$granted,$ticket){++$calls;check($action==='services'&&$body['sub']==='42'&&isset($body['ticket']),'Ticket and subject must be checked together');if(!$granted)throw new RuntimeException('Revoked');return $reply;};
check(PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1000,$ticket),'Valid session with no other visible services');
$granted=false;check(PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1059,$ticket)&&$calls===1,'Bounded positive cache');
check(!PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1060,$ticket),'Revocation checked after cache interval');
$granted=true;check(PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1061,$ticket),'Newly valid session');
$granted=false;unset($_SESSION['portal_access_check']);check(!PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1062,$ticket),'Background session check bypasses old success');
$granted=true;$reply['issuer']='https://other.example.org/';check(!PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1063,$ticket),'Wrong issuer');
$reply['issuer']=$config['portal_url'];$reply['client_id']='other';check(!PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1064,$ticket),'Wrong service');
check(!PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1065,null),'Missing ticket fails closed');
$reply['client_id']='service';check(PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1066,$ticket),'Valid session restored');
$granted=false;check(!PortalSessionAccess\sessionAllowed($config,'42','binding',$request,1067,'9999999999.'.str_repeat('b',64)),'Changed ticket must not reuse cached authorization');
echo "PASS portal-session revocation, strict issuer/client/ticket binding, bounded cache and outage behavior\n";
