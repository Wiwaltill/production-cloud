<?php
declare(strict_types=1);

function portal_sso_request(array $config, string $action, array $data = []): array
{
    if (!portal_sso_supported()) {
        throw new DomainException('Für SSO werden PHP ab 8.2 und die Erweiterung cURL benötigt.');
    }
    $url = $config['portal_url'];
    [$host, $ips] = portal_url_addresses($url);
    $body = '';
    $limit = $action === 'accounts' ? 1024 * 1024 : 64 * 1024;
    $resolve = array_map(static fn(string $ip): string => str_contains($ip, ':') ? '[' . $ip . ']' : $ip, $ips);
    $curl = curl_init($url . '?api=v1/' . $action);
    if ($curl === false || !curl_setopt_array($curl, [
        CURLOPT_POST => true,
        CURLOPT_POSTFIELDS => http_build_query(['client_id' => $config['client_id']] + $data, '', '&', PHP_QUERY_RFC3986),
        CURLOPT_HTTPHEADER => ['Content-Type: application/x-www-form-urlencoded', 'Accept: application/json', 'X-Portal-Key: ' . $config['key']],
        CURLOPT_PROTOCOLS => CURLPROTO_HTTPS,
        CURLOPT_SSL_VERIFYPEER => true,
        CURLOPT_SSL_VERIFYHOST => 2,
        CURLOPT_FOLLOWLOCATION => false,
        CURLOPT_PROXY => '',
        CURLOPT_RESOLVE => [$host . ':443:' . implode(',', $resolve)],
        CURLOPT_CONNECTTIMEOUT => 3,
        CURLOPT_TIMEOUT => 4,
        CURLOPT_WRITEFUNCTION => static function ($handle, string $chunk) use (&$body, $limit): int {
            if (strlen($body) + strlen($chunk) > $limit) return 0;
            $body .= $chunk;
            return strlen($chunk);
        },
    ])) {
        throw new RuntimeException('Die sichere Portal-Verbindung konnte nicht initialisiert werden.');
    }
    $ok = curl_exec($curl);
    $status = curl_getinfo($curl, CURLINFO_RESPONSE_CODE);
    curl_close($curl);
    if ($ok && $action === 'exchange' && $status === 400) {
        throw new DomainException('Der Anmeldecode wurde abgelehnt. Bitte starte die Portalanmeldung erneut.');
    }
    if (!$ok || $status !== 200) {
        if ($action === 'services') throw new DomainException($status ? 'Die Diensteliste konnte nicht geladen werden (HTTP ' . $status . ').' : 'Das Portal ist für die Diensteliste derzeit nicht erreichbar.', (int)$status);
        throw new DomainException('Das Produktionsportal hat die Anfrage nicht bestätigt. Bitte Portal-Adresse und Kopplungsschlüssel prüfen.');
    }
    $decoded = json_decode($body, true);
    if (!is_array($decoded)) throw new RuntimeException('Ungültige Portal-Antwort.');
    return $decoded;
}

function portal_sso_supported(): bool
{
    return function_exists('curl_init') && defined('FILTER_FLAG_GLOBAL_RANGE');
}

function portal_sso_token(mixed $value): bool { return is_string($value) && preg_match('/^[a-f0-9]{64}$/D', $value) === 1; }
function portal_sso_config(): ?array {
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['portal_connection']);
    $config = json_decode($row['setting_value'] ?? '', true);
    return is_array($config) && portal_sso_token($config['client_id'] ?? null) && portal_sso_token($config['key'] ?? null) && is_string($config['portal_url'] ?? null) ? $config : null;
}
function portal_sso_https(): bool { return (!empty($_SERVER['HTTPS']) && $_SERVER['HTTPS'] !== 'off') || (int)($_SERVER['SERVER_PORT'] ?? 0) === 443; }
function portal_sso_enabled(?array $c): bool { return !empty($c['enabled']) && portal_sso_https() && portal_sso_supported(); }
function portal_sso_fingerprint(array $c): string { return hash('sha256', $c['portal_url'] . "\0" . $c['client_id'] . "\0" . $c['key']); }
function portal_sso_callback_url(): string {
    $row = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['public_url']);
    $base = $row['setting_value'] ?? '';
    if (!valid_instance_url($base, config()['base_path'])) return '';
    return $base . '/portal-login';
}
function portal_sso_login_url(): string { return (config()['base_path'] ?? '') . '/portal-login'; }
function portal_identity_key(array $c, string $sub): string { return 'portal_i_' . substr(hash('sha256', $c['portal_url'] . "\0" . $sub), 0, 40); }
function portal_subject(mixed $sub): string {
    if (!is_string($sub) || !preg_match('/^[a-z0-9._:-]{1,128}$/Di', $sub)) throw new InvalidArgumentException('Ungültige Portalidentität.');
    return $sub;
}
function portal_user_managed(int $id): bool { return one('SELECT setting_key FROM settings WHERE setting_key = ?', ['portal_user_' . $id]) !== null; }
function portal_sso_connection_branding(array $config, string $callback): array
{
    return portal_sso_connection_reply($config, $callback, portal_sso_request($config, 'connection'));
}
function portal_sso_connection_reply(array $config, string $callback, array $reply): array
{
    if (($reply['version'] ?? null) !== 1 || ($reply['issuer'] ?? null) !== $config['portal_url']
        || ($reply['client_id'] ?? null) !== $config['client_id']) {
        throw new DomainException('Die Portal-URL oder Dienst-ID stimmt mit der Antwort des Portals nicht überein.');
    }
    if (($reply['redirect_uri'] ?? null) !== $callback) {
        $actual = is_string($reply['redirect_uri'] ?? null) ? $reply['redirect_uri'] : '(keine Adresse)';
        throw new DomainException('Bitte im Produktionsportal die Rücksprungadresse auf „' . $callback . '“ ändern. Dort ist derzeit „' . $actual . '“ eingetragen.');
    }
    $brand = $reply['branding'] ?? [];
    $result = [];
    foreach (['primary_color', 'header_color'] as $key) {
        if (is_string($brand[$key] ?? null) && preg_match('/\A#[a-f0-9]{6}\z/i', $brand[$key])) {
            $result[$key] = strtolower($brand[$key]);
        }
    }
    if (is_string($brand['company_name'] ?? null) && preg_match('/\A[^\x00-\x1f\x7f]{0,120}\z/u', $brand['company_name'])) {
        $result['company_name'] = $brand['company_name'];
    }
    if (in_array($brand['theme'] ?? null, ['system', 'light', 'dark'], true)) $result['theme'] = $brand['theme'];

    $logo = $brand['logo_url'] ?? null;
    if (is_string($logo) && filter_var($logo, FILTER_VALIDATE_URL)) {
        $parts = parse_url($logo);
        $issuer = parse_url($config['portal_url']);
        if (($parts['scheme'] ?? null) === 'https' && strcasecmp($parts['host'] ?? '', $issuer['host']) === 0
            && ($parts['port'] ?? 443) === ($issuer['port'] ?? 443)
            && !isset($parts['user']) && !isset($parts['fragment']) && !str_contains($logo, '\\')) {
            $result['logo_url'] = $logo;
        }
    }
    return $result;
}

function portal_connection_check(array $c): array {
    $callback = portal_sso_callback_url();
    if ($callback === '' || !portal_sso_https()) throw new InvalidArgumentException('Die Kopplung muss über die öffentliche HTTPS-Adresse eingerichtet werden.');
    $brand = portal_sso_connection_branding($c, $callback);
    $brand['logo_key'] = !empty($brand['logo_url']) ? portal_logo_download($c, $brand['logo_url']) : '';
    return $brand;
}
function portal_sso_save(array $input): void {
    $old = portal_sso_config();
    $c = ['portal_url' => trim((string)($input['portal_url'] ?? '')), 'client_id' => trim((string)($input['client_id'] ?? '')), 'key' => trim((string)($input['portal_key'] ?? '')), 'enabled' => isset($input['portal_enabled']), 'use_branding' => isset($input['portal_branding'])];
    $same = $old && $old['portal_url'] === $c['portal_url'] && $old['client_id'] === $c['client_id'];
    if ($same && $c['key'] === '') $c['key'] = $old['key'];
    if (!portal_sso_token($c['client_id']) || !portal_sso_token($c['key'])) throw new InvalidArgumentException('Bitte Dienst-ID und Kopplungsschlüssel aus dem Portal eintragen.');
    if (!$same || $c['key'] !== $old['key'] || $c['enabled']) {
        $c['branding'] = portal_connection_check($c); $c['confirmed_at'] = time();
    } else { $c['branding'] = $old['branding'] ?? []; $c['confirmed_at'] = $old['confirmed_at'] ?? 0; }
    setting_write('portal_connection', json_encode($c, JSON_THROW_ON_ERROR));
}
function portal_local_user(array $c, array $identity, bool $setupImport = false): array {
    if (($identity['iss'] ?? null) !== $c['portal_url']) throw new InvalidArgumentException('Die Portalidentität stammt nicht vom gekoppelten Portal.');
    $sub = portal_subject($identity['sub'] ?? null); $key = portal_identity_key($c, $sub);
    $name = $identity['name'] ?? '';
    if (!is_string($name) || !preg_match('/^[^\x00-\x1f\x7f]{1,150}$/uD', $name)) $name = 'Portal-Konto ' . $sub;
    db()->beginTransaction();
    try {
        // Serialize imports and callbacks; never let a stale connection create accounts.
        $stored = one('SELECT setting_value FROM settings WHERE setting_key = ? FOR UPDATE', ['portal_connection']);
        $fresh = json_decode($stored['setting_value'] ?? '', true);
        if (!$fresh || !hash_equals(portal_sso_fingerprint($fresh), portal_sso_fingerprint($c)) || (empty($fresh['enabled']) && !$setupImport)) throw new InvalidArgumentException('Die Portalverbindung wurde geändert oder deaktiviert.');
        $record = one('SELECT setting_value FROM settings WHERE setting_key = ?', [$key]);
        $mapping = json_decode($record['setting_value'] ?? '', true);
        if ($mapping) {
            $user = one('SELECT * FROM users WHERE id = ? AND email = ? AND active = 1', [$mapping['id'], $mapping['email']]);
            if (!$user) throw new InvalidArgumentException('Das zugeordnete Konto ist deaktiviert oder wurde geändert.');
        } else {
            $email = 'portal-' . substr(hash('sha256', $key), 0, 48) . '@sso.invalid';
            query("INSERT INTO users (name, email, password_hash, role, active, must_change_password) VALUES (?, ?, '!', 'freelancer', 1, 0)", [$name, $email]);
            $user = one('SELECT * FROM users WHERE id = ?', [(int)db()->lastInsertId()]);
            setting_write('portal_user_' . $user['id'], json_encode(['issuer' => $c['portal_url'], 'sub' => $sub], JSON_THROW_ON_ERROR));
            setting_write($key, json_encode(['id' => (int)$user['id'], 'email' => $email, 'sub' => $sub], JSON_THROW_ON_ERROR));
        }
        $username = $identity['username'] ?? null;
        if (is_string($username) && preg_match('/^[a-z0-9][a-z0-9._-]{2,63}$/Di', $username)) setting_write('portal_username_' . $user['id'], $username);
        if (portal_user_managed((int)$user['id'])) { query('UPDATE users SET name = ? WHERE id = ?', [$name, $user['id']]); $user['name'] = $name; }
        db()->commit(); return $user;
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
}
function portal_sso_pending(array $c): array {
    return ['state' => bin2hex(random_bytes(32)), 'verifier' => bin2hex(random_bytes(32)), 'expires' => time() + 600, 'connection' => portal_sso_fingerprint($c)];
}
function portal_sso_validate_pending(array $c, mixed $pending, mixed $state, mixed $code): array {
    if (!is_array($pending) || ($pending['expires'] ?? 0) <= time() || !is_string($pending['connection'] ?? null) || !hash_equals($pending['connection'], portal_sso_fingerprint($c)) || !portal_sso_token($state) || !portal_sso_token($code) || !is_string($pending['state'] ?? null) || !hash_equals($pending['state'], $state) || !portal_sso_token($pending['verifier'] ?? null)) throw new InvalidArgumentException('Die Portalanmeldung ist abgelaufen oder ungültig. Bitte starte sie erneut.');
    return ['code' => $code, 'verifier' => $pending['verifier']];
}
function portal_login_route(): never {
    header('Referrer-Policy: no-referrer');
    if (!in_array($_SERVER['REQUEST_METHOD'],['GET','POST'],true)) {header('Allow: GET, POST');fail(405,'Ungültige Anmeldemethode.');}
    $c = portal_sso_config();
    if (!portal_sso_enabled($c)) { $_SESSION['portal_login_error']='Die Portalverbindung ist nicht verfügbar. Bitte HTTPS und PHP-Erweiterungen prüfen.'; redirect(['page'=>'login']); }
    try {
        if ($_SERVER['REQUEST_METHOD']==='GET') {
            unset($_SESSION['signed_out']);
            $reply=portal_sso_request($c,'connection');
            if(($reply['issuer']??null)!==$c['portal_url'] || ($reply['client_id']??null)!==$c['client_id'])throw new DomainException('Die Kopplung wurde nicht bestätigt.');
            $return=$_SESSION['portal_return_to']??url();unset($_SESSION['portal_return_to']);
            header('Location: '.PortalSuiteSaml\SamlSp::begin($c['portal_url'],portal_sso_callback_url(),$reply['saml']??[],portal_sso_fingerprint($c),$return),true,303);exit;
        }
        $claim=PortalSuiteSaml\SamlSp::consume(portal_sso_fingerprint($c));
        $identity=PortalSuiteSaml\SamlSp::identity($claim,portal_sso_request($c,'saml-session',['code'=>$claim['code'],'sub'=>$claim['sub']]),$c['portal_url']);
        $user = portal_local_user($c, $identity);
        remember_forget(); session_regenerate_id(true);
        $_SESSION = ['portal_saml'=>$_SESSION['portal_saml']??[], 'user_id' => (int)$user['id'], 'auth_hash' => hash('sha256', $user['password_hash']), 'csrf' => bin2hex(random_bytes(32)), 'last_seen' => time(), 'portal_auth' => portal_sso_fingerprint($c), 'portal_subject' => $identity['sub'],'portal_profile_email'=>is_string($identity['email']??null)?mb_substr($identity['email'],0,254):''];
        $services = portal_services_identity($c, $identity);
        if ($services !== null) $_SESSION['portal_service_menu'] = $services;
        header('Location: '.PortalSuiteSaml\SamlSp::returnTarget($claim['return_to'],url()),true,303);exit;
    } catch (DomainException|InvalidArgumentException $e) { $_SESSION['portal_login_error'] = $e->getMessage(); }
    catch (Throwable $e) { error_log('Production Cloud: Portalanmeldung fehlgeschlagen.'); $_SESSION['portal_login_error'] = 'Die Portalanmeldung ist derzeit nicht verfügbar.'; }
    redirect(['page' => 'login', 'local' => '1']);
}
function portal_account_sync(array $c, bool $setupImport = false): int {
    $reply = portal_sso_request($c, 'accounts');
    if (($reply['issuer'] ?? null) !== $c['portal_url'] || ($reply['client_id'] ?? null) !== $c['client_id'] || !is_array($reply['accounts'] ?? null)) throw new InvalidArgumentException('Die Kontoliste konnte nicht bestätigt werden.');
    $count = 0;
    foreach ($reply['accounts'] as $account) {
        if (!is_array($account)) continue;
        portal_local_user($c, ['iss' => $c['portal_url']] + $account, $setupImport); $count++;
    }
    return $count;
}
function portal_sso_action(string $action, array $user): void {
    require_admin($user);
    try {
        $c = portal_sso_config();
        if ($action === 'portal_save') portal_sso_save($_POST);
        elseif ($action === 'portal_test') {
            if (!$c) throw new InvalidArgumentException('Bitte zuerst die Portalverbindung einrichten.');
            $c['branding'] = portal_connection_check($c); $c['confirmed_at'] = time();
            setting_write('portal_connection', json_encode($c, JSON_THROW_ON_ERROR));
        } elseif ($action === 'portal_sync') {
            if (!$c || !portal_sso_https()) throw new InvalidArgumentException('Bitte zuerst eine geprüfte HTTPS-Kopplung speichern.');
            // Explicit admin-only import also prepares roles before SSO activation.
            portal_account_sync($c, true);
        } elseif ($action === 'portal_map') {
            if (!$c) throw new InvalidArgumentException('Bitte zuerst die Portalverbindung einrichten.');
            $sub = portal_subject($_POST['portal_subject'] ?? null);
            $reply = portal_sso_request($c, 'accounts');
            if (($reply['issuer'] ?? null) !== $c['portal_url'] || ($reply['client_id'] ?? null) !== $c['client_id'] || !is_array($reply['accounts'] ?? null) || !array_filter($reply['accounts'], fn($a) => is_array($a) && ($a['sub'] ?? null) === $sub)) throw new InvalidArgumentException('Dieses Portal-Konto ist für den Dienst nicht freigegeben.');
            $target = one('SELECT * FROM users WHERE id = ? AND active = 1', [(int)($_POST['local_user_id'] ?? 0)]);
            if (!$target || portal_user_managed((int)$target['id']) || $target['must_change_password']) throw new InvalidArgumentException('Bitte ein aktives lokales Konto mit eigenem Passwort auswählen.');
            setting_write(portal_identity_key($c, $sub), json_encode(['id' => (int)$target['id'], 'email' => $target['email'], 'sub' => $sub], JSON_THROW_ON_ERROR));
        }
        flash('Portal-Einstellungen gespeichert.'); redirect(['page' => 'settings']);
    } catch (DomainException $e) { throw new InvalidArgumentException($e->getMessage()); }
}
function portal_display_settings(array $s): array {
    $c = portal_sso_config();
    if (!portal_sso_enabled($c) || empty($c['use_branding'])) return $s;
    $brand = $c['branding'] ?? [];
    if (isset($brand['company_name'])) $s['company_name'] = $brand['company_name'];
    $options = portal_brand_options();
    if ($options['colors'] === 'portal') foreach (['primary_color'=>'accent','header_color'=>'header_color'] as $from=>$to) if(isset($brand[$from]))$s[$to]=$brand[$from];
    if ($options['colors'] === 'off') $s['accent']=$s['header_color']='#0d6efd';
    $s['logo'] = $brand['logo_key'] ?? '';
    return $s;
}
function portal_services_identity(array $c, array $identity): ?array {
    $ticket=$identity['services_ticket']??null; $sub=$identity['sub']??null;
    if (($identity['iss']??null)!==$c['portal_url'] || !is_string($sub) || !preg_match('/^[a-z0-9._:-]{1,128}$/Di',$sub) || !is_string($ticket) || !preg_match('/^([0-9]{1,12})\.([a-f0-9]{64})$/D',$ticket,$match)) return null;
    $expiry=$identity['services_expires']??$match[1];
    if (!(is_int($expiry)||(is_string($expiry)&&ctype_digit($expiry)))) return null;
    $expires=min((int)$expiry,(int)$match[1],time()+28800); if($expires<=time())return null;
    return ['connection'=>portal_sso_fingerprint($c),'subject'=>$sub,'ticket'=>$ticket,'expires'=>$expires];
}
function portal_services_session(array $c): ?array {
    $session=$_SESSION['portal_service_menu']??null;
    return is_array($session) && ($session['expires']??0)>time() && ($session['connection']??'')===portal_sso_fingerprint($c) && is_string($session['subject']??null) && is_string($session['ticket']??null) ? $session : null;
}
function portal_services_reply(array $c, array $reply): array {
    if(($reply['issuer']??null)!==$c['portal_url'] || ($reply['client_id']??null)!==$c['client_id'] || !is_array($reply['services']??null))throw new InvalidArgumentException('Das Portal hat die Diensteliste nicht für diese Kopplung bestätigt.');
    $links=[];
    foreach($reply['services'] as $service){
        if(!is_array($service)||!is_string($service['name']??null)||!is_string($service['url']??null))continue;
        if (array_key_exists('launch_url', $service)) {
            $prefix=$c['portal_url'].(str_contains($c['portal_url'],'?')?'&':'?').'launch=';
            if (!is_string($service['launch_url']) || !preg_match('/\A'.preg_quote($prefix,'/').'(?:client|link|sso)%3A[a-zA-Z0-9_-]{1,128}\z/',$service['launch_url'])) continue;
            $service['url']=$service['launch_url'];
        }
        $url=$service['url'];$parts=parse_url($url);
        if(!filter_var($url,FILTER_VALIDATE_URL)||($parts['scheme']??null)!=='https'||isset($parts['user'])||isset($parts['pass'])||str_contains($url,'\\'))continue;
        $links[]=['name'=>$service['name'],'url'=>$url,'icon'=>is_string($service['icon']??null)?$service['icon']:'globe'];
    }
    return $links;
}
function portal_sso_service_links(array $c): array {
    $session=portal_services_session($c);if(!$session)return [];
    if(($session['refresh_after']??0)>time()&&isset($session['status']))return $session['links']??[];
    $links=[];$status='ok';$message='';
    try{$links=portal_services_reply($c,portal_sso_request($c,'services',['sub'=>$session['subject'],'ticket'=>$session['ticket']]));}
    catch(Throwable $e){
        $status=$e instanceof DomainException&&$e->getCode()===403?'login':'unavailable';
        $message=$e instanceof DomainException||$e instanceof InvalidArgumentException?$e->getMessage():'Die Diensteliste konnte derzeit nicht geladen werden.';
        if($e instanceof DomainException&&$e->getCode()===404)$message.=' Bitte die Portal-Installation auf die aktuelle Version aktualisieren.';
    }
    $_SESSION['portal_service_menu']=array_replace($session,['links'=>$links,'status'=>$status,'message'=>$message,'refresh_after'=>time()+60]);
    return $links;
}
function portal_services_status(array $c): array {
    $session=portal_services_session($c);
    if(!$session)return ['state'=>'login','message'=>'Für die Diensteliste ist eine erneute Portal-Anmeldung erforderlich.'];
    if(($session['status']??'ok')==='login')return ['state'=>'login','message'=>'Das Portal hat den Dienste-Zugang abgelehnt. Bitte erneut über das Portal anmelden.'];
    if(($session['status']??'ok')!=='ok')return ['state'=>'unavailable','message'=>$session['message']??'Die Diensteliste konnte nicht geladen werden.'];
    return ['state'=>'ok','message'=>empty($session['links'])?'Das Portal meldet für dieses Konto keine weiteren Dienste.':''];
}
function portal_url_addresses(string $url): array {
    $parts = parse_url($url);
    $host = $parts['host'] ?? '';
    if (!filter_var($url, FILTER_VALIDATE_URL) || ($parts['scheme'] ?? '') !== 'https'
        || !preg_match('/\A[a-z0-9][a-z0-9.-]*\.[a-z][a-z0-9-]*\z/i', $host)
        || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])
        || (($parts['port'] ?? 443) !== 443) || str_contains($url, '\\')) {
        throw new DomainException('Bitte die öffentliche HTTPS-Adresse des Produktionsportals ohne URL-Parameter eingeben.');
    }
    $addresses = dns_get_record($host, DNS_A | DNS_AAAA);
    $ips = array_values(array_filter(array_map(static fn(array $record) => $record['ip'] ?? $record['ipv6'] ?? null, $addresses ?: [])));
    if (!$ips) throw new DomainException('Die Portal-Adresse konnte nicht aufgelöst werden.');
    foreach ($ips as $ip) {
        if (!filter_var($ip, FILTER_VALIDATE_IP, FILTER_FLAG_GLOBAL_RANGE)
            || str_starts_with(strtolower($ip), '::ffff:')) {
            throw new DomainException('Die Portal-Adresse muss eine öffentliche IP-Adresse verwenden.');
        }
    }

    return [$host, $ips];
}

function portal_logo_download(array $c, string $url): string {
    $issuer = parse_url($c['portal_url']); $parts = parse_url($url);
    if (($parts['scheme'] ?? '') !== 'https' || strtolower($parts['host'] ?? '') !== strtolower($issuer['host'] ?? '') || isset($parts['user']) || isset($parts['pass']) || isset($parts['query']) || isset($parts['fragment'])) throw new InvalidArgumentException('Ungültige Portal-Logo-Adresse.');
    [$host, $ips] = portal_url_addresses($url);
    $resolve = array_map(fn($ip) => str_contains($ip, ':') ? '[' . $ip . ']' : $ip, $ips); $body = '';
    $handle = curl_init($url);
    curl_setopt_array($handle, [CURLOPT_PROTOCOLS => CURLPROTO_HTTPS, CURLOPT_FOLLOWLOCATION => false, CURLOPT_PROXY => '', CURLOPT_SSL_VERIFYPEER => true, CURLOPT_SSL_VERIFYHOST => 2, CURLOPT_RESOLVE => [$host . ':443:' . implode(',', $resolve)], CURLOPT_CONNECTTIMEOUT => 3, CURLOPT_TIMEOUT => 4, CURLOPT_WRITEFUNCTION => static function ($h, string $chunk) use (&$body): int { if (strlen($body) + strlen($chunk) > 5 * 1024 * 1024) return 0; $body .= $chunk; return strlen($chunk); }]);
    $ok = curl_exec($handle); $status = curl_getinfo($handle, CURLINFO_RESPONSE_CODE); curl_close($handle);
    $image = $ok && $status === 200 ? @getimagesizefromstring($body) : false;
    if (!$image || !in_array($image['mime'] ?? '', ['image/png', 'image/jpeg', 'image/webp'], true)) throw new InvalidArgumentException('Das Portal-Logo konnte nicht geladen werden.');
    $key = hash('sha256', 'portal-logo:' . $body);
    if (is_file(storage_path($key)) && hash_file('sha256', storage_path($key)) === hash('sha256', $body)) return $key;
    if (file_put_contents(storage_path($key), $body, LOCK_EX) !== strlen($body)) throw new RuntimeException('Portal-Logo konnte nicht gespeichert werden.');
    chmod(storage_path($key), 0600); return $key;
}
function portal_refresh(): void {
    $c = portal_sso_config();
    if (!portal_sso_enabled($c) || empty($c['use_branding']) || (int)($c['checked_at'] ?? $c['confirmed_at'] ?? 0) > time() - 300) return;
    $old = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['portal_connection'])['setting_value'];
    $c['checked_at'] = time(); $claimed = json_encode($c, JSON_THROW_ON_ERROR);
    if (query('UPDATE settings SET setting_value = ? WHERE setting_key = ? AND setting_value = ?', [$claimed, 'portal_connection', $old])->rowCount() !== 1) return;
    try {
        $c['branding'] = portal_connection_check($c); $c['confirmed_at'] = time();
        query('UPDATE settings SET setting_value = ? WHERE setting_key = ? AND setting_value = ?', [json_encode($c, JSON_THROW_ON_ERROR), 'portal_connection', $claimed]);
    } catch (Throwable $e) { error_log('Production Cloud: Portal-Design derzeit nicht aktualisierbar.'); }
}

function portal_theme_default(): string {
    $c = portal_sso_config();
    $theme = portal_sso_enabled($c) && !empty($c['use_branding']) ? ($c['branding']['theme'] ?? 'system') : 'system';
    return in_array($theme, ['system', 'light', 'dark'], true) ? $theme : 'system';
}
function portal_accounts_locked(): bool { return portal_sso_config() !== null; }
function portal_account_label(array $user): string {
    $username = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['portal_username_' . $user['id']])['setting_value'] ?? '';
    return $username !== '' ? $username : (portal_user_managed((int)$user['id']) ? 'Portal-Konto' : $user['email']);
}
// Includes explicit mappings of pre-existing accounts, without changing their credentials.
function portal_user_connected(int $id): bool {
    $c=portal_sso_config();if(!$c)return portal_user_managed($id);
    foreach(all("SELECT setting_key,setting_value FROM settings WHERE setting_key LIKE 'portal_i_%'") as $row){
        $mapping=json_decode($row['setting_value'],true);
        if(is_array($mapping)&&(int)($mapping['id']??0)===$id&&is_string($mapping['sub']??null)&&hash_equals(portal_identity_key($c,$mapping['sub']),$row['setting_key']))return true;
    }
    return false;
}
function portal_role_update(array $actor, int $id, string $role, ?bool $active=null): void {
    require_admin($actor);
    if (!isset(ROLES[$role])) throw new InvalidArgumentException('Ungültige Rolle.');
    if (!portal_user_connected($id)) throw new InvalidArgumentException('Dieses Konto wird lokal verwaltet.');
    db()->beginTransaction();
    try {
        $admins = array_map(fn($row) => (int)$row['id'], array_filter(all("SELECT id FROM users WHERE role = 'admin' AND active = 1 ORDER BY id FOR UPDATE"),fn($u)=>!portal_sso_enabled(portal_sso_config())||portal_user_connected((int)$u['id'])));
        if (!in_array((int)$actor['id'], $admins, true)) fail(403, 'Nur ein aktiver Administrator kann Rollen ändern.');
        $target = one('SELECT * FROM users WHERE id = ? FOR UPDATE', [$id]);
        if (!$target) throw new InvalidArgumentException('Konto nicht gefunden.');
        $active??=(bool)$target['active'];
        if($id===(int)$actor['id']&&($role!=='admin'||!$active))throw new InvalidArgumentException('Der eigene Admin-Zugang muss aktiv bleiben.');
        if (($role !== 'admin'||!$active) && $admins === [$id]) throw new InvalidArgumentException('Mindestens ein aktiver Administrator muss erhalten bleiben.');
        query('UPDATE users SET role = ?, active = ? WHERE id = ?', [$role, (int)$active, $id]); db()->commit();
    } catch (Throwable $e) { if (db()->inTransaction()) db()->rollBack(); throw $e; }
}
function portal_sync_team(): bool {
    $c = portal_sso_config(); if (!portal_sso_enabled($c)) return true;
    $record = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['portal_sync_state']);
    $state = json_decode($record['setting_value'] ?? '', true);
    $fingerprint = portal_sso_fingerprint($c);
    if (($state['connection'] ?? '') === $fingerprint && (int)($state['checked'] ?? 0) > time() - 60) return !empty($state['ok']);
    $claim = json_encode(['connection'=>$fingerprint,'checked'=>time(),'ok'=>false]);
    if ($record) {
        if (query('UPDATE settings SET setting_value = ? WHERE setting_key = ? AND setting_value = ?', [$claim,'portal_sync_state',$record['setting_value']])->rowCount() !== 1) return true;
    } else { query('INSERT IGNORE INTO settings (setting_key, setting_value) VALUES (?, ?)', ['portal_sync_state',$claim]); }
    try { portal_account_sync($c); $ok = true; }
    catch (Throwable $e) { $ok = false; }
    query('UPDATE settings SET setting_value = ? WHERE setting_key = ? AND setting_value = ?', [json_encode(['connection'=>$fingerprint,'checked'=>time(),'ok'=>$ok]),'portal_sync_state',$claim]);
    return $ok;
}
function portal_sso_uses_branding(): bool { $c = portal_sso_config(); return portal_sso_enabled($c) && !empty($c['use_branding']); }
function portal_brand_options(): array {
    $raw = one('SELECT setting_value FROM settings WHERE setting_key = ?', ['portal_brand_options']);
    $options = json_decode($raw['setting_value'] ?? '', true);
    return ['colors'=>in_array($options['colors'] ?? '', ['portal','off','local'], true) ? $options['colors'] : 'portal', 'logo'=>in_array($options['logo'] ?? '', ['portal','app'], true) ? $options['logo'] : 'portal'];
}
function portal_design_save(array $input): void {
    if (!portal_sso_uses_branding()) throw new InvalidArgumentException('Bitte zuerst die Übernahme des Portal-Firmenauftritts aktivieren.');
    $options = ['colors'=>$input['portal_colors'] ?? null,'logo'=>$input['portal_logo_source'] ?? null];
    if (!in_array($options['colors'],['portal','off','local'],true) || !in_array($options['logo'],['portal','app'],true)) throw new InvalidArgumentException('Bitte gültige Logo- und Farboptionen auswählen.');
    if ($options['colors']==='local') foreach(['accent','header_color'] as $key) if (!is_string($input[$key] ?? null) || !preg_match('/^#[a-f0-9]{6}$/Di',$input[$key])) throw new InvalidArgumentException('Bitte gültige Hex-Farbcodes eingeben.');
    db()->beginTransaction();
    try {
        setting_write('portal_brand_options',json_encode($options,JSON_THROW_ON_ERROR));
        if($options['colors']==='local') foreach(['accent','header_color'] as $key) setting_write($key,strtolower($input[$key]));
        db()->commit();
    } catch(Throwable $e){if(db()->inTransaction())db()->rollBack();throw $e;}
}
function portal_header_logo(): string {
    if (portal_sso_uses_branding() && portal_brand_options()['logo']==='app') return asset('production-cloud.svg');
    return portal_display_settings(settings())['logo'] !== '' ? url(['page'=>'logo']) : '';
}
