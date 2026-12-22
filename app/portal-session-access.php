<?php
declare(strict_types=1);
namespace PortalSessionAccess;
/** Recheck active service membership; a cached success is valid for at most 60 seconds. */
function allowed(array $config, mixed $subject, string $binding, callable $request, ?int $now = null): bool
{
    $now ??= time();
    if (!is_string($subject) || $subject === '' || strlen($subject) > 128) return false;
    $cached = $_SESSION['portal_access_check'] ?? [];
    if (($cached['binding'] ?? null) === $binding && ($cached['sub'] ?? null) === $subject
        && ($cached['checked_at'] ?? 0) > $now - 60 && ($cached['checked_at'] ?? 0) <= $now) return true;
    unset($_SESSION['portal_access_check']);
    try {
        $reply = $request($config, 'accounts');
        if (($reply['issuer'] ?? null) !== $config['portal_url'] || ($reply['client_id'] ?? null) !== $config['client_id']
            || !is_array($reply['accounts'] ?? null)) return false;
        foreach ($reply['accounts'] as $account) {
            if (is_array($account) && ($account['sub'] ?? null) === $subject) {
                $_SESSION['portal_access_check'] = ['binding'=>$binding, 'sub'=>$subject, 'checked_at'=>$now];
                return true;
            }
        }
    } catch (\Throwable $error) { return false; }
    return false;
}
