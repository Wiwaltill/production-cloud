<?php
declare(strict_types=1);
require_once __DIR__.'/portal-pairing/Wizard.php';

function render_portal_settings(): void {
    $c = portal_sso_config(); $failed = in_array($_POST['action'] ?? '', ['portal_save','portal_test'], true) && http_response_code() >= 400; ?>
<section class="card card-body mb-4" id="sso"><h2 class="h5">Single Sign-on · Produktionsportal</h2><p><span class="badge <?= $failed?'text-bg-warning':($c?'text-bg-success':'text-bg-secondary') ?>"><?= $failed?'Kopplung nicht bestätigt':($c?'Gekoppelt':'Nicht gekoppelt') ?></span></p><p class="small text-body-secondary">Lege im Produktionsportal unter „System → Dienste koppeln“ einen eigenen Dienst für Production Cloud mit dieser Rücksprungadresse an. Gib dort die gewünschten Konten frei.</p><p class="text-break"><code><?= e(portal_sso_callback_url() ?: 'Bitte diese Seite über die öffentliche HTTPS-Adresse öffnen.') ?></code></p>
<?php if (!portal_sso_https() || !portal_sso_supported()): ?><p class="alert alert-warning">Für die Kopplung sind HTTPS und PHP mit cURL erforderlich.</p><?php endif ?>
<?php if ($c): ?><p><span class="badge <?= portal_sso_enabled($c) ? 'text-bg-success' : 'text-bg-secondary' ?>"><?= portal_sso_enabled($c) ? 'SSO aktiv' : 'SSO inaktiv' ?></span> <small class="text-body-secondary">Letzter bestätigter Kontakt: <?= e(date('d.m.Y H:i', (int)($c['confirmed_at'] ?? 0))) ?></small></p><div class="d-flex flex-wrap gap-2 mb-3"><?php form_start('portal_test'); ?><button class="btn btn-outline-secondary btn-sm">Verbindung prüfen</button></form><?php form_start('portal_sync'); ?><button class="btn btn-outline-secondary btn-sm">Freigegebene Konten übernehmen</button></form></div><?php endif ?>
<?php if (portal_sso_enabled($c)): $serviceStatus=portal_services_status($c); ?>
<details class="border-top pt-3 mb-3"><summary class="text-primary small">Dienste-Verbindung</summary><p class="small text-body-secondary" role="status"><?= e($serviceStatus['message']!==''?$serviceStatus['message']:'Die freigegebenen Dienste werden automatisch geladen.') ?></p><?php form_start($serviceStatus['state']==='login'?'portal_services_login':'portal_services_refresh'); ?><button class="btn btn-outline-secondary btn-sm text-nowrap"><?= $serviceStatus['state']==='login'?'Erneut über Portal anmelden':'Dienste erneut abrufen' ?></button></form></details>
<?php endif ?>
<?php PortalSuitePairing\Wizard::render(); ?>
<?php form_start('portal_save'); field('portal_url', 'Portal-Adresse', $c['portal_url'] ?? '', 'url', true, 2048); field('client_id', 'Dienst-ID', $c['client_id'] ?? '', required: true, max: 64); ?><label class="form-label d-block mb-3">Kopplungsschlüssel<input class="form-control" type="password" name="portal_key" maxlength="64" pattern="[0-9a-f]{64}" autocomplete="new-password"<?= !$c ? ' required' : '' ?>></label><p class="small text-body-secondary">Bei bestehender Kopplung leer lassen, um den gespeicherten Schlüssel zu behalten. Für Production Cloud einen eigenen Dienst verwenden; der Stromplaner-Schlüssel hat eine andere Rücksprungadresse.</p><label class="form-check mb-2"><input class="form-check-input" type="checkbox" name="portal_branding"<?= $c === null || !empty($c['use_branding']) ? ' checked' : '' ?>> Firmenauftritt vom Portal übernehmen</label><label class="form-check mb-3"><input class="form-check-input" type="checkbox" name="portal_enabled"<?= !empty($c['enabled']) ? ' checked' : '' ?>> Anmeldung über das Produktionsportal aktivieren</label><button class="btn btn-primary">Verbindung und Einstellungen speichern</button></form>
<p class="small text-body-secondary mt-3">Neue Portal-Konten werden als Freelancer ohne Produktionsfreigaben angelegt. Rollen und Freigaben vergibst du unter „Team“. Bei aktivem SSO erfolgt die Anmeldung ausschließlich über das Portal. Prüfe vor dem Aktivieren die Kontenzuordnungen und App-Adminrechte.</p>
<?php if ($c): ?><details><summary class="text-primary small">Portal-Konto einem bestehenden lokalen Konto zuordnen</summary><p class="small text-body-secondary">Die Portal-Konto-ID findest du im Portal. Eine Zuordnung erfolgt nur ausdrücklich, niemals anhand gleicher Namen oder E-Mail-Adressen. Daten und Rolle des lokalen Kontos bleiben erhalten.</p><?php form_start('portal_map'); field('portal_subject', 'Portal-Konto-ID', required: true, max: 128); ?><label class="form-label d-block mb-3">Bestehendes Konto<select class="form-select" name="local_user_id" required><option value="">Bitte auswählen</option><?php foreach (all('SELECT id, name, email FROM users WHERE active = 1 AND must_change_password = 0 ORDER BY name') as $local): if (portal_user_managed((int)$local['id'])) continue; ?><option value="<?= (int)$local['id'] ?>"><?= e($local['name'] . ' · ' . $local['email']) ?></option><?php endforeach ?></select></label><button class="btn btn-outline-primary" data-confirm="Dieses Portal-Konto erhält die Rechte und den Datenzugriff des ausgewählten lokalen Kontos. Zuordnung speichern?">Konto zuordnen</button></form></details><?php endif ?></section>
<?php }
function render_portal_login(): void {
    $c = portal_sso_config();
    if (isset($_SESSION['portal_login_error'])) { echo '<div class="alert alert-danger" role="alert">' . e($_SESSION['portal_login_error']) . '</div>'; unset($_SESSION['portal_login_error']); }
    if (!empty($c['enabled'])) echo '<a class="btn btn-primary w-100 mb-3" href="' . e(portal_sso_login_url()) . '">' . icon('login') . ' Mit Produktionsportal anmelden</a><p class="small text-body-secondary">Die Anmeldung erfolgt ausschließlich über das Produktionsportal.</p>';
}
function render_portal_services(): void {
    $c=portal_sso_config();if(!portal_sso_enabled($c))return;$links=portal_sso_service_links($c); ?>
<div class="nav-item dropdown"><button class="nav-link dropdown-toggle d-flex align-items-center gap-2" type="button" data-bs-toggle="dropdown" aria-expanded="false" aria-label="Produktionsportal und Dienste"><?= header_icon('services') ?><span>Dienste</span></button><ul class="dropdown-menu dropdown-menu-end shadow-sm pc-services-menu" aria-label="Dienste"><li><a class="dropdown-item d-flex align-items-center gap-2" href="<?= e($c['portal_url']) ?>" target="_blank" rel="noopener noreferrer"><?= header_icon('home') ?><span>Produktionsportal<span class="visually-hidden"> (öffnet in einem neuen Tab)</span></span></a></li><?php if($links): ?><li><hr class="dropdown-divider"></li><?php endif ?><?php foreach($links as $link): ?><li><a class="dropdown-item d-flex align-items-center gap-2 text-wrap" href="<?= e($link['url']) ?>" target="_blank" rel="noopener noreferrer"><?= portal_service_icon($link['icon']) ?><span dir="auto"><?= e($link['name']) ?><span class="visually-hidden"> (öffnet in einem neuen Tab)</span></span></a></li><?php endforeach ?>
</ul></div>
<?php }
function render_portal_users(array $actor): void {
    require_once __DIR__.'/AccountUi.php';
    $synced = portal_sync_team(); $users = array_values(array_filter(all('SELECT id,name,email,role,active FROM users ORDER BY name,id'),fn($u)=>portal_user_connected((int)$u['id'])));
    $admins = array_map(fn($row)=>(int)$row['id'],array_filter($users,fn($u)=>$u['role']==='admin'&&!empty($u['active']))); ?>
<div class="mb-4"><h1 class="h3">Team</h1><p class="text-body-secondary">Konten und Profile werden im Produktionsportal verwaltet. Hier vergibst du Rollen; Produktionsfreigaben bleiben bei der jeweiligen Produktion.</p></div>
<?php if(!$synced): ?><p class="alert alert-warning">Portal-Konten konnten gerade nicht synchronisiert werden. Bestehende Konten und Rollen bleiben erhalten.</p><?php endif ?>
<div class="suite-team vstack gap-3"><section class="card card-body"><h2 class="h5">Konten</h2>
<?php foreach($users as $account): $last=$admins===[(int)$account['id']]; ?>
<div class="suite-account-row"><?php form_start('portal_role'); ?><input type="hidden" name="user_id" value="<?= (int)$account['id'] ?>"><input type="hidden" name="status_present" value="1"><?php PortalSuiteUi\AccountUi::row(['name'=>$account['name'],'username'=>portal_account_label($account),'email'=>$account['email'],'self'=>(int)$account['id']===(int)$actor['id']],fn()=>PortalSuiteUi\AccountUi::controls(['name'=>$account['name'],'roles'=>['admin'=>'Admin','member'=>'Nutzer','freelancer'=>'Freelancer'],'role'=>$account['role'],'active'=>$account['active'],'disabled'=>(int)$account['id']===(int)$actor['id']])); ?></form></div>
<?php endforeach ?></section><section class="card card-body"><h2 class="h5">Rollen</h2><p class="small">Admins verwalten alle Produktionen und das System. Nutzer bearbeiten alle Produktionen. Freelancer sehen ausdrücklich freigegebene Produktionen.</p></section></div>

<?php }
function render_portal_profile(array $user): void {
    require_once __DIR__.'/AccountUi.php';$c=portal_sso_config();$label=portal_account_label($user);
    PortalSuiteUi\AccountUi::profile(['name'=>$user['name'],'username'=>$label==='Portal-Konto'?'':$label,'email'=>$_SESSION['portal_profile_email']??'','avatar'=>user_avatar_key((int)$user['id'])!==''?url(['page'=>'avatar']):'','role'=>['admin'=>'Admin','member'=>'Nutzer','freelancer'=>'Freelancer'][$user['role']]??$user['role'],'sso'=>true],$c['portal_url']??null);
}
function render_portal_brand_controls(array $s): void {
    $c=portal_sso_config();$options=portal_brand_options();$brand=$c['branding']??[];
    $portalLogo=!empty($brand['logo_key'])?url(['page'=>'logo','source'=>'portal']):'';
    $src=portal_header_logo(); ?>
<p class="small text-body-secondary">Der Firmenname kommt vom Portal. Logoquelle und Farben kannst du für diese Instanz auswählen; deine bisherigen lokalen Einstellungen bleiben gespeichert.</p>
<?php form_start('portal_design'); ?><div data-portal-design data-portal-logo="<?= e($portalLogo) ?>" data-app-logo="<?= e(asset('production-cloud.svg')) ?>" data-portal-primary="<?= e($brand['primary_color']??'#0d6efd') ?>" data-portal-header="<?= e($brand['header_color']??'#0d6efd') ?>">
<label class="form-label d-block mb-3">Logo<select class="form-select" name="portal_logo_source"><?php options(['portal'=>'Portal-Logo','app'=>'Production-Cloud-Logo'],$options['logo']); ?></select></label>
<img width="180" height="70" class="logo-preview object-fit-contain mb-2" data-portal-logo-preview alt="Vorschau des ausgewählten Logos"<?= $src!==''?' src="'.e($src).'"':' hidden' ?>><p class="small text-body-secondary" data-portal-logo-empty<?= $src!==''?' hidden':'' ?>>Für diese Auswahl ist kein Logo hinterlegt.</p>
<label class="form-label d-block mb-3">Farben<select class="form-select" name="portal_colors"><?php options(['portal'=>'An · Portalfarben verwenden','off'=>'Aus · Standardfarben verwenden','local'=>'Eigene Farben'],$options['colors']); ?></select></label>
<fieldset data-portal-color-fields<?= $options['colors']!=='local'?' disabled hidden':'' ?>><?php render_brand_controls($s,false); ?></fieldset>
<div class="brand-preview rounded p-3 mb-3" data-portal-preview><div class="d-flex align-items-center gap-2"><img width="120" height="36" class="brand-preview-logo flex-shrink-0" data-portal-header-logo alt=""<?= $src!==''?' src="'.e($src).'"':' hidden' ?>><strong class="text-break"><?= e(portal_display_settings($s)['company_name'].' · '.$s['app_name']) ?></strong></div><span class="d-block small">Header-Vorschau</span></div></div><button class="btn btn-primary">Design speichern</button></form>
<?php }

function render_portal_password_help(): void {
    require_once __DIR__.'/saml/AuthUi.php';
    $c=portal_sso_config();$helpBrand=portal_display_settings(settings());
    render_head('Passworthilfe · '.$helpBrand['app_name'].($helpBrand['company_name']!==''?' · '.$helpBrand['company_name']:'')); ?>
<body class="bg-body-tertiary d-flex flex-column min-vh-100">
<?php PortalSuiteUi\AuthUi::header($helpBrand['company_name'],'',$helpBrand['app_name'],asset('production-cloud.svg')); ?>
<main class="container py-5 flex-grow-1"><section class="card card-body p-4 suite-auth shadow-sm">
<?php PortalSuiteUi\AuthUi::heading('Passwort verwalten','Bei gekoppeltem SSO wird dein Passwort im Produktionsportal verwaltet.','key-fill'); ?>
<div class="row g-2"><?php if($c): ?><div class="col-sm-6"><a class="btn btn-primary w-100" href="<?= e($c['portal_url']) ?>" target="_blank" rel="noopener noreferrer">Produktionsportal öffnen<span class="visually-hidden"> (öffnet in einem neuen Tab)</span></a></div><?php endif ?><div class="col-sm-6"><a class="btn btn-secondary w-100" href="<?= e(url(['page'=>'login'])) ?>">Zur Anmeldung</a></div></div>
</section></main><?php require_once __DIR__.'/portal-updater/footer.php';PortalSuiteUi\footer('Production Cloud','Wiwaltill/production-cloud',null); ?></body></html>
<?php }
