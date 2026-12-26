<?php
declare(strict_types=1);
require_once __DIR__.'/portal-updater/controller.php';
$updateState=PortalSuiteUpdater\run([
 'root'=>dirname(__DIR__),'webroot'=>dirname(__DIR__).'/public','state'=>(isset($legacyUpdaterState)&&is_file($legacyUpdaterState.'/update-in-progress.json')?$legacyUpdaterState:updater_state_path(config())),
 'name'=>'Production Cloud','repository'=>'Wiwaltill/production-cloud','manifest'=>'portal-version.json',
 'allowed'=>['app/','public/','bin/','config.example.php','schema.sql','portal-version.json','.htaccess','LICENSE','README.md'],
 'protected'=>['config.local.php','storage/','.portal-updater/'],
 'required'=>['public/assets/session-watch.js','app/AccountUi.php','app/portal-updater/brand.php','app/portal-pairing/Http.php','app/portal-pairing/Wizard.php','app/portal-pairing-adapter.php','public/assets/portal-pairing.js','public/portal-setup.php','app/portal-updater/cleanup.php','app/portal-updater/program-files.php','app/saml/AuthUi.php','public/assets/native-submit.mjs','app/saml/SamlSp.php','app/saml/vendor/autoload.php','app/saml/vendor/onelogin/php-saml/src/Saml2/Response.php','public/assets/suite-ui.js','public/assets/suite-ui.css','app/portal-session-access.php','app/portal-updater/footer.php','public/assets/updater-ui.js','public/index.php','app/core.php','app/portal-updater/maintenance.php','app/portal-updater/engine.php','app/portal-updater/controller.php','app/portal-updater/view.php','app/portal-updater/ui.js','portal-version.json'],
 'url'=>url(['page'=>'updates']),'is_admin'=>true,'csrf_name'=>'csrf','csrf'=>$_SESSION['csrf']
]);
render_header($user,'updates');
PortalSuiteUpdater\render($updateState);
echo '<script src="'.e(asset('updater-ui.js')).'" defer></script>';
render_footer();
