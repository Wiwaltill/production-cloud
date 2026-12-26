<?php
declare(strict_types=1);
namespace PortalSessionAccess;
/** The services endpoint verifies grant, account, key and originating portal session. */
function sessionAllowed(array $config,mixed $subject,string $binding,callable $request,?int $now=null,mixed $ticket=null): bool
{
    $now??=time();
    if(!is_string($subject)||$subject===''||strlen($subject)>128||!is_string($ticket)||!preg_match('/\A[0-9]{1,12}\.[a-f0-9]{64}\z/',$ticket))return false;
    $ticketHash=hash('sha256',$ticket);$cached=$_SESSION['portal_access_check']??[];
    if(($cached['binding']??null)===$binding&&($cached['sub']??null)===$subject&&($cached['ticket']??null)===$ticketHash&&($cached['checked_at']??0)>$now-60&&($cached['checked_at']??0)<=$now)return true;
    unset($_SESSION['portal_access_check']);
    try{
        $reply=$request($config,'services',['sub'=>$subject,'ticket'=>$ticket]);
        if(($reply['issuer']??null)!==$config['portal_url']||($reply['client_id']??null)!==$config['client_id']||!is_array($reply['services']??null))return false;
        $_SESSION['portal_access_check']=['binding'=>$binding,'sub'=>$subject,'ticket'=>$ticketHash,'checked_at'=>$now];return true;
    }catch(\Throwable){return false;}
}
