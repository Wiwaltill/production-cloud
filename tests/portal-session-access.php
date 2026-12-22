<?php
declare(strict_types=1);
require __DIR__.'/../app/portal-session-access.php';
function check(bool $ok,string $message):void {if(!$ok)throw new RuntimeException($message);}
$config=['portal_url'=>'https://portal.example.test/index.php','client_id'=>'service'];$_SESSION=[];$calls=0;
$reply=['issuer'=>$config['portal_url'],'client_id'=>'service','accounts'=>[['sub'=>'42']]];
$request=static function($config,$action)use(&$calls,&$reply){++$calls;check($action==='accounts','Wrong endpoint');return $reply;};
check(PortalSessionAccess\allowed($config,'42','binding',$request,1000),'Granted account allowed');
$reply['accounts']=[];
check(PortalSessionAccess\allowed($config,'42','binding',$request,1059)&&$calls===1,'Positive cache bounded');
check(!PortalSessionAccess\allowed($config,'42','binding',$request,1060)&&$calls===2,'Revocation must apply at next check after 60 seconds');
$reply['accounts']=[['sub'=>42]];check(!PortalSessionAccess\allowed($config,'42','binding',$request,1061),'Subject type must remain a string');
$reply['accounts']=[['sub'=>'42']];$reply['issuer']='https://other.example.test';check(!PortalSessionAccess\allowed($config,'42','binding',$request,1062),'Wrong issuer rejected');
$reply['issuer']=$config['portal_url'];$reply['client_id']='other';check(!PortalSessionAccess\allowed($config,'42','binding',$request,1063),'Wrong service rejected');
$reply['client_id']='service';check(PortalSessionAccess\allowed($config,'42','binding',$request,1064),'Valid membership restored');
$reply['accounts']=[];check(!PortalSessionAccess\allowed($config,'42','changed-binding',$request,1065),'Connection changes must invalidate cache');
check(!PortalSessionAccess\allowed($config,'42','binding',static function(){throw new RuntimeException('Offline');},1100),'Unavailable portal must not confirm access');
echo "SSO grant revocation, strict identity, connection changes, bounded cache and outage checks passed.\n";
