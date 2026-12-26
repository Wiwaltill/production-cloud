<?php
declare(strict_types=1);
require dirname(__DIR__) . '/app/core.php';
$count = 0;
function check(bool $ok, string $label): void { global $count; if (!$ok) throw new RuntimeException('FAIL: ' . $label); $count++; echo 'PASS: ' . $label . "\n"; }
function rejects(callable $fn, string $label): void { try { $fn(); } catch (InvalidArgumentException $e) { check(true, $label); return; } check(false, $label); }
check(instance_url_from_request(['HTTP_HOST' => 'Cloud.Example.org', 'HTTP_X_FORWARDED_HOST' => 'attacker.invalid'], '') === 'https://cloud.example.org', 'Automatic instance URL normalizes host and ignores forwarded headers');
check(instance_url_from_request(['HTTP_HOST' => 'example.org:8443'], '/cloud') === 'https://example.org:8443/cloud', 'Automatic instance URL preserves install subdirectory and explicit port');
check(instance_url_from_request(['SERVER_NAME' => 'example.org'], '/cloud') === 'https://example.org/cloud', 'Automatic instance URL supports server-name fallback');
check(instance_url_from_request(['HTTP_HOST' => '[::1]:8443'], '') === 'https://[::1]:8443', 'Automatic instance URL supports IPv6 hosts');
foreach (['evil.invalid/path', 'evil.invalid?query', 'user@evil.invalid', 'evil.invalid#fragment', "evil.invalid\r\nHost: other.invalid", 'evil.invalid:99999', 'evil.invalid\\path'] as $host) check(instance_url_from_request(['HTTP_HOST' => $host], '') === null, 'Automatic instance URL rejects malformed host: ' . json_encode($host));
check(!valid_instance_url('https://example.org/other', '/cloud'), 'Stored instance URL must match configured install path');
check(!valid_instance_url('https://user:pass@example.org', ''), 'Instance URL rejects embedded credentials');
check(valid_instance_url('https://example.org/cloud', '/cloud'), 'Previously stored HTTPS instance URL remains valid');
check(str_contains(bootstrap_theme('#ffffff'), '--bs-btn-color:#111111') && str_contains(bootstrap_theme('#000000'), '--bs-btn-color:#ffffff'), 'Bootstrap branding selects readable button text for bright and dark colors');
check(!str_contains(bootstrap_theme('invalid; color:red'), 'invalid') && str_contains(bootstrap_theme('invalid; color:red'), '#0d6efd'), 'Bootstrap theme rejects unsafe colors and uses standard primary');
check(str_contains(bootstrap_theme('#F3941E', '#213D4C'), 'background-color:#213D4C!important') && str_contains(bootstrap_theme('#F3941E', '#213D4C'), '--bs-btn-bg:#F3941E'), 'Header and primary colors remain independent');
check(!str_contains(bootstrap_theme('#123456', 'red;}evil{'), 'evil'), 'Header color rejects unsafe CSS');
check(str_contains(bootstrap_theme('#F3941E'), '.btn-outline-primary{--bs-btn-color:#F3941E;--bs-btn-border-color:#F3941E;--bs-btn-hover-bg:#F3941E;') && str_contains(bootstrap_theme('#ffffff'), '--bs-btn-hover-color:#111111') && str_contains(bootstrap_theme('#000000'), '--bs-btn-hover-color:#ffffff'), 'Outline primary buttons use corporate colors and readable hover text');
check(str_contains(bootstrap_theme('#F3941E'), '.dropdown-menu{--bs-dropdown-link-active-bg:#F3941E;--bs-dropdown-link-active-color:#111111;') && str_contains(bootstrap_theme('#213D4C'), '--bs-dropdown-link-active-color:#ffffff'), 'Active history suggestions use the configured accent and readable text');
check(str_contains(bootstrap_theme('#F3941E'), 'border-color:#F3941E;box-shadow:0 0 0 .25rem rgba(243,148,30,.25)') && str_contains(bootstrap_theme('#F3941E'), '--bs-dropdown-link-hover-bg:#cf7e1a;--bs-dropdown-link-hover-color:#111111'), 'Focus rings and dropdown hover colors follow the instance accent');
check(brand_ink('#ffffff') === '#111111' && brand_ink('#213D4C') === '#ffffff', 'Header contrast selects readable text');
$portalTest = ['portal_url' => 'https://portal.example.invalid/index.php', 'client_id' => str_repeat('a', 64), 'key' => str_repeat('b', 64)];
$callback = 'https://cloud.example.invalid/portal-login';
$connection = ['version'=>1,'issuer'=>$portalTest['portal_url'],'client_id'=>$portalTest['client_id'],'redirect_uri'=>$callback,'branding'=>[]];
check(portal_sso_connection_reply($portalTest, $callback, $connection) === [], 'Portal accepts the exact query-free callback');
try {
    portal_sso_connection_reply($portalTest, $callback, array_replace($connection,['redirect_uri'=>'https://cloud.example.invalid/portal-login.php']));
    check(false, 'Mismatched callback must be rejected');
} catch (DomainException $e) {
    check(str_contains($e->getMessage(), $callback) && str_contains($e->getMessage(), '„https://cloud.example.invalid/portal-login.php“'), 'Callback mismatch reports expected and registered addresses without relaxing validation');
}
$expires=time()+3600;$ticket=$expires.'.'.str_repeat('e',64);
$servicesIdentity=['iss'=>$portalTest['portal_url'],'sub'=>'1','services_ticket'=>$ticket,'services_expires'=>(string)$expires];
check(portal_services_identity($portalTest,$servicesIdentity)['expires']===$expires,'Services ticket accepts numeric timestamp returned as JSON string');
check(portal_services_identity($portalTest,array_diff_key($servicesIdentity,['services_expires'=>true]))['expires']===$expires,'Services ticket can derive expiry from signed ticket prefix');
check(portal_services_identity($portalTest,array_replace($servicesIdentity,['services_expires'=>time()-1]))===null,'Expired services ticket is rejected');
check(portal_services_identity($portalTest,array_replace($servicesIdentity,['iss'=>'https://foreign.invalid']))===null,'Services ticket remains bound to authenticated portal issuer');
$serviceReply=['issuer'=>$portalTest['portal_url'],'client_id'=>$portalTest['client_id'],'services'=>[['name'=>'Stromplaner','url'=>'https://power.example.invalid/','icon'=>'bolt'],['name'=>'CrewDispo','url'=>'https://crew.example.invalid/','icon'=>'calendar'],['name'=>'Unsafe','url'=>'javascript:alert(1)']]];
check(count(portal_services_reply($portalTest,$serviceReply))===2,'Services response retains all valid authorized apps and filters unsafe URLs');
rejects(fn()=>portal_services_reply($portalTest,array_replace($serviceReply,['client_id'=>str_repeat('f',64)])),'Services list from another client is rejected');
$_SESSION['portal_service_menu']=portal_services_identity($portalTest,$servicesIdentity);
$_SESSION['portal_service_menu']+=['status'=>'ok','links'=>portal_services_reply($portalTest,$serviceReply),'refresh_after'=>time()+60];
check(count(portal_sso_service_links($portalTest))===2,'Service cache retains multiple authorized apps');
$_SESSION['portal_service_menu']['status']='unavailable';$_SESSION['portal_service_menu']['message']='HTTP 503';
check(portal_services_status($portalTest)['message']==='HTTP 503','Service failure is visible instead of appearing as an empty authorization list');
unset($_SESSION['portal_service_menu']);
check(portal_services_status($portalTest)['state']==='login','Missing services credentials request a fresh portal sign-in');
$launchPrefix=$portalTest['portal_url'].(str_contains($portalTest['portal_url'],'?')?'&':'?').'launch=';
$launchReply=['issuer'=>$portalTest['portal_url'],'client_id'=>$portalTest['client_id'],'services'=>[['name'=>'Tool','url'=>'https://tool.example.org/admin','launch_url'=>$launchPrefix.'client%3Aexample']]];
check((portal_services_reply($portalTest,$launchReply))[0]['url']===$launchPrefix.'client%3Aexample','Service menu uses portal transition');
foreach (['https://other.example.org/?launch=client%3Aexample',$launchPrefix.'client%3Aexample&url=https://other.example.org/',$launchPrefix.'client%3Aexample#fragment',$launchPrefix.'client%3Aexample/extra',[],null] as $unsafeLaunch){
    $launchReply['services'][0]['launch_url']=$unsafeLaunch;
    check(portal_services_reply($portalTest,$launchReply)===[],'Untrusted launch endpoint rejected');
}
unset($launchReply['services'][0]['launch_url']);
check((portal_services_reply($portalTest,$launchReply))[0]['url']==='https://tool.example.org/admin','Older portal response remains compatible');
$pending = portal_sso_pending($portalTest); $code = str_repeat('c', 64);
check($pending['state'] !== $pending['verifier'] && portal_sso_token($pending['state']) && portal_sso_token($pending['verifier']), 'Portal state and verifier are independent secure tokens');
check(portal_sso_validate_pending($portalTest, $pending, $pending['state'], $code) === ['code' => $code, 'verifier' => $pending['verifier']], 'Portal exchange sends the original verifier with the one-time code');
rejects(fn() => portal_sso_validate_pending($portalTest, $pending, str_repeat('d', 64), $code), 'Portal callback rejects foreign state');
rejects(fn() => portal_sso_validate_pending($portalTest, array_replace($pending, ['expires' => time()-1]), $pending['state'], $code), 'Portal callback rejects expired login');
rejects(fn() => portal_sso_validate_pending(array_replace($portalTest, ['key' => str_repeat('e',64)]), $pending, $pending['state'], $code), 'Portal callback rejects changed coupling');
rejects(fn() => portal_sso_validate_pending($portalTest, null, $pending['state'], $code), 'Portal callback rejects absent or consumed pending login');
rejects(fn() => portal_sso_validate_pending($portalTest, $pending, $pending['state'], ['bad']), 'Portal callback rejects malformed code');
rejects(fn() => portal_subject('../admin'), 'Portal subject rejects path-like identities');
check(strlen(portal_identity_key($portalTest, 'portal-test-1')) <= 50, 'Portal identity keys fit the existing settings schema without migration');
check(portal_identity_key($portalTest, '1') !== portal_identity_key(array_replace($portalTest,['portal_url'=>'https://other.invalid/index.php']), '1'), 'Portal identities are bound to issuer and stable subject');
check(bootstrap_status('running') === 'text-bg-success' && bootstrap_status('missing') === 'text-bg-secondary', 'Production statuses use standard Bootstrap badges');
check(e('<script>"&') === '&lt;script&gt;&quot;&amp;', 'HTML output is escaped');
check(valid_date('2028-02-29') === '2028-02-29', 'Leap date accepted');
check(valid_date('') === null, 'Empty date remains unset');
rejects(fn() => valid_date('2026-02-29'), 'Invalid leap date rejected');
rejects(fn() => valid_date('2026-13-01'), 'Invalid month rejected');
rejects(fn() => valid_date('tomorrow'), 'Relative date rejected');
check(safe_filename('../../private/show.vwx') === 'show.vwx', 'Unix paths stripped from filename');
check(safe_filename('C:\\private\\show.show') === 'show.show', 'Windows paths stripped from filename');
check(safe_filename("rider\r\n.pdf") === 'rider.pdf', 'Control characters stripped from filename');
check(safe_filename('') === 'Datei', 'Empty filename has safe fallback');
check(bytes_label(52428800) === '50,0 MB', '50 MB show file size rendered');
check(editor(['role' => 'admin']), 'Admin can edit');
check(editor(['role' => 'member']), 'Member can edit');
check(!editor(['role' => 'freelancer']), 'Freelancer cannot edit');
rejects(fn() => password_validate('short'), 'Short password rejected');
rejects(fn() => password_validate(str_repeat('a', 73)), 'Bcrypt truncation avoided');
password_validate('correct-horse-battery'); check(true, 'Long passphrase accepted');
$_POST = ['title' => 'Weihnachtsmarkt 2026', 'status' => 'planning', 'start_date' => '2026-12-01', 'end_date' => '2026-12-24', 'rider' => 'Strom 32 A'];
$v = production_values(); check($v[0] === 'Weihnachtsmarkt 2026' && $v[8] === 'Strom 32 A', 'Production fields include editable rider');
$_POST['end_date'] = '2026-11-30'; rejects(fn() => production_values(), 'Reversed date range rejected');
$_POST['end_date'] = '2026-12-24'; $_POST['status'] = 'injected'; rejects(fn() => production_values(), 'Unknown production status rejected');
$_SESSION = ['csrf' => 'test-token']; $_POST = ['csrf' => 'wrong'];
try { csrf_check(); check(false, 'Wrong CSRF token rejected'); } catch (DomainException $e) { check($e->getCode() === 403, 'Wrong CSRF token rejected'); }
$_POST = ['csrf' => 'test-token']; csrf_check(); check(true, 'Matching CSRF token accepted');
foreach (json_decode(file_get_contents(__DIR__ . '/category-cases.json'), true) as [$name, $mime, $expected]) check(infer_document_category($name, $mime) === $expected, 'Automatic file category: ' . $name);
$templates = default_job_templates();
$_POST = ['template_id' => 'rigging']; check(new_job_values($templates) === ['Rigging', 'roof'], 'Quick job uses template name without custom title');
$_POST = ['template_id' => 'audio', 'title' => 'FOH & Delay']; check(new_job_values($templates) === ['FOH & Delay', 'audio'], 'Optional custom title overrides template name');
$_POST = ['discipline' => 'video']; check(new_job_values($templates) === ['Video', 'video'], 'Manual job name falls back to selected discipline');
$_POST = ['template_id' => 'deleted']; rejects(fn() => new_job_values($templates), 'Stale template selection rejected');
$input = ['template_id' => ['audio', ''], 'template_name' => ['PA', 'Streaming'], 'template_discipline' => ['audio', 'video']];
$custom = validate_job_templates($input, $templates); check($custom[0]['name'] === 'PA' && $custom[1]['name'] === 'Streaming', 'Template names and custom additions supported');
$input['template_name'][1] = 'pa'; rejects(fn() => validate_job_templates($input, $templates), 'Duplicate template labels rejected');
$_POST = ['title' => 'Titel', 'status' => 'planning']; check(production_values(['rider' => 'Bestehende technische Notiz'])[8] === 'Bestehende technische Notiz', 'Missing legacy rider input does not erase stored notes');
check(strlen(document_title(str_repeat('x', 240) . '.pdf')) === 200, 'Automatic document names fit database field');
check(strlen(document_title(str_repeat('Ä', 140) . '.pdf')) <= 200, 'Unicode document titles remain editable within existing field limits');
$records = []; foreach (DISCIPLINES as $id => $name) $records[] = ['id' => $id, 'name' => $name, 'active' => true];
$disciplineInput = ['discipline_id' => array_column($records, 'id'), 'discipline_name' => array_column($records, 'name'), 'discipline_active' => array_column($records, 'id')];
$disciplineInput['discipline_name'][2] = 'Tontechnik';
$disciplineInput['discipline_id'][] = ''; $disciplineInput['discipline_name'][] = 'Streaming';
$changed = validate_disciplines($disciplineInput, $records);
check($changed[2]['id'] === 'audio' && $changed[2]['name'] === 'Tontechnik', 'Renaming a discipline preserves its stable identifier');
$customDiscipline = $changed[array_key_last($changed)];
check($customDiscipline['active'] && strlen($customDiscipline['id']) <= 30, 'Custom disciplines fit existing database without migration');
$_POST = ['discipline' => $customDiscipline['id']]; check(new_job_values([], [$customDiscipline['id'] => 'Streaming']) === ['Streaming', $customDiscipline['id']], 'Custom discipline creates job without mandatory name');
$invalid = $disciplineInput; $invalid['discipline_active'] = []; $invalid['discipline_id'] = array_column($records, 'id'); $invalid['discipline_name'] = array_column($records, 'name'); rejects(fn() => validate_disciplines($invalid, $records), 'At least one active discipline required');
$invalid = $disciplineInput; array_shift($invalid['discipline_id']); array_shift($invalid['discipline_name']); rejects(fn() => validate_disciplines($invalid, $records), 'Existing discipline identifiers cannot be discarded');
$invalid = $disciplineInput; $invalid['discipline_name'][1] = $invalid['discipline_name'][0]; rejects(fn() => validate_disciplines($invalid, $records), 'Duplicate discipline names rejected');

check(production_today(new DateTimeImmutable('2026-12-17T23:30:00Z')) === '2026-12-18', 'Status date uses Berlin midnight, independently of server timezone');
check(production_today(new DateTimeImmutable('2026-07-01T22:30:00Z')) === '2026-07-02', 'Status date observes Berlin daylight saving time');
foreach ([
    ['planning','2026-12-19','2026-12-20','planning'],
    ['confirmed','2026-12-19','2026-12-20','confirmed'],
    ['planning','2026-12-18','2026-12-18','running'],
    ['confirmed','2026-12-17','2026-12-18','running'],
    ['running','2026-12-17','2026-12-18','running'],
    ['planning','2026-12-16','2026-12-17','completed'],
    ['confirmed','2026-12-16','2026-12-17','completed'],
    ['running','2026-12-16','2026-12-17','completed'],
    ['planning','2026-12-17',null,'running'],
    ['planning',null,null,'planning'],
    ['planning',null,'2026-12-18','planning'],
    ['planning',null,'2026-12-17','completed'],
    ['completed','2026-12-19','2026-12-20','completed'],
    ['archived','2026-12-17','2026-12-17','archived'],
] as [$status,$start,$end,$expected]) check(dated_production_status($status,$start,$end,'2026-12-18') === $expected, 'Date-driven status: '.implode(' / ',[$status,$start??'no start',$end??'no end',$expected]));

check(place_search_query('  Burg Baesweiler  ') === 'Burg Baesweiler', 'Place queries trim whitespace');
foreach (['ab', str_repeat('a',201), ['invalid']] as $query) rejects(fn()=>place_search_query($query),'Invalid place query rejected before contacting upstream');
$places=place_search_results(['features'=>[['properties'=>['name'=>'Burg Baesweiler','street'=>'Burgstraße','housenumber'=>'16','postcode'=>'52499','city'=>'Baesweiler','country'=>'Deutschland']],['properties'=>[]],['properties'=>['name'=>'Burg Baesweiler','street'=>'Burgstraße','housenumber'=>'16','postcode'=>'52499','city'=>'Baesweiler','country'=>'Deutschland']]]]);
check(count($places)===1 && $places[0]['label']==='Burg Baesweiler, Burgstraße 16, 52499 Baesweiler, Deutschland','Place suggestions combine venue and complete address without duplicates');
$long=place_search_results(['features'=>[['properties'=>['name'=>str_repeat('Ä',150)]]]]);
check(strlen($long[0]['label'])<=200 && preg_match('//u',$long[0]['label'])===1,'Long place labels fit existing UTF-8 byte limit');
rejects(fn()=>place_search_query("\xff\xff\xff"),'Invalid UTF-8 place query rejected');
echo "\n$count checks passed.\n";
