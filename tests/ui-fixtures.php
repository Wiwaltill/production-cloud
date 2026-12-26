<?php
declare(strict_types=1);
// Called only by integration.php with its disposable database and explicit output path.
function render_ui_fixtures(string $directory, array $admin, array $freelancer): void {
    if (!is_dir($directory) && !mkdir($directory, 0700, true)) throw new RuntimeException('Cannot create UI fixture directory.');
    $_SESSION['csrf'] = str_repeat('a', 64);
    // Synthetic photos exercise the actual gallery/card markup without real files.
    foreach (['Bootstrap_Bild_A.png', 'Bootstrap_Bild_B.png'] as $name) {
        query("INSERT INTO documents (production_id, job_id, title, category) VALUES (1, 1, ?, 'photo')", [$name]);
        $id = (int)db()->lastInsertId();
        query("INSERT INTO file_versions (document_id, version, original_name, storage_key, mime, size, sha256, note, uploaded_by) VALUES (?, 1, ?, ?, 'image/png', 68, ?, '', 1)", [$id, $name, str_repeat('a', 64), str_repeat('b', 64)]);
    }
    foreach (['dashboard' => [], 'archive' => ['view' => 'archive'], 'job' => ['id' => 1, 'job' => 1], 'production' => ['id' => 1], 'new' => [], 'settings' => [], 'users' => [], 'account' => []] as $name => $get) {
        $_GET = $get; ob_start(); $page = $name === 'job' ? 'production' : $name;
        render_header($admin, $page);
        switch ($name) {
            case 'dashboard': case 'archive': render_dashboard($admin); break;
            case 'job': case 'production': render_production($admin); break;
            case 'new': render_new(); break;
            case 'settings': render_settings(); break;
            case 'users': render_users($admin); break;
            case 'account': render_account($admin); break;
        }
        render_footer(); file_put_contents($directory . '/' . $name . '.html', ob_get_clean());
    }
    ob_start(); render_login(null); file_put_contents($directory . '/login.html', ob_get_clean());
    ob_start(); render_password_recovery('forgot', null); file_put_contents($directory . '/forgot.html', ob_get_clean());
    file_put_contents($directory . '/theme.css', bootstrap_theme(settings()['accent'], settings()['header_color']));

    // Coupled UI fixtures use synthetic portal data; no portal requests are made.
    $portal = ['portal_url'=>'https://portal.example.invalid/index.php','client_id'=>str_repeat('c',64),'key'=>str_repeat('d',64),'enabled'=>true,'use_branding'=>true,'confirmed_at'=>time(),'branding'=>['company_name'=>'Portal Company','primary_color'=>'#f3941e','header_color'=>'#213d4c','logo_key'=>str_repeat('a',64),'theme'=>'system']];
    query('INSERT INTO settings (setting_key,setting_value) VALUES (?,?)',['portal_connection',json_encode($portal)]);
    query('INSERT INTO settings (setting_key,setting_value) VALUES (?,?)',['portal_sync_state',json_encode(['connection'=>portal_sso_fingerprint($portal),'checked'=>time(),'ok'=>true])]);
    foreach([1,2] as $uid){$fixtureAccount=one('SELECT id,email FROM users WHERE id=?',[$uid]);if($fixtureAccount)setting_write(portal_identity_key($portal,'ui-fixture-'.$uid),json_encode(['id'=>$uid,'email'=>$fixtureAccount['email'],'sub'=>'ui-fixture-'.$uid]));}
    $_SERVER['HTTPS']='on';
    $_SESSION['portal_service_menu']=['connection'=>portal_sso_fingerprint($portal),'subject'=>'fixture','ticket'=>'fixture','expires'=>time()+3600,'refresh_after'=>time()+3600,'status'=>'ok','links'=>[['name'=>'Stromplaner','url'=>'https://power.example.invalid/','icon'=>'bolt'],['name'=>'CrewDispo','url'=>'https://crew.example.invalid/','icon'=>'users'],['name'=>'Stromanschluss','url'=>'https://plug.example.invalid/','icon'=>'plug'],['name'=>'Musik','url'=>'https://music.example.invalid/','icon'=>'music']]];
    foreach(['portal-brand','portal-team','portal-profile'] as $name){
        $_GET=[];ob_start();render_header($admin,$name==='portal-brand'?'settings':($name==='portal-team'?'users':'account'));
        if($name==='portal-brand'){echo '<section class="card card-body">';render_portal_brand_controls(settings());echo '</section>';}
        elseif($name==='portal-team')render_users($admin);
        else render_account(array_replace($admin,['name'=>str_repeat('Profilname',12),'email'=>str_repeat('account',18).'@example.invalid']));
        render_footer();file_put_contents($directory.'/'.$name.'.html',ob_get_clean());
    }
    unset($_SERVER['HTTPS'],$_SESSION['portal_service_menu']);
    query("DELETE FROM settings WHERE setting_key LIKE 'portal!_%' ESCAPE '!'");
    // Fragments use the same path as live asynchronous replies.
    $p = production(1, $admin); $j = job(1, 1);
    ob_start(); render_job_tabs($p, all('SELECT * FROM jobs WHERE production_id = 1 ORDER BY id'), $j); $tabs = ob_get_clean();
    file_put_contents($directory . '/job-tabs.html', $tabs);
}
