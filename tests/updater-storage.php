<?php
declare(strict_types=1);
require __DIR__.'/../app/core.php';
$root=realpath(__DIR__.'/..');
if(updater_state_path(['storage'=>sys_get_temp_dir()])!==$root.'/.portal-updater')throw new RuntimeException('External data storage leaked into updater state.');
if(updater_state_path(['storage'=>$root.'/public'])!==$root.'/.portal-updater')throw new RuntimeException('Public storage accepted.');
if(updater_state_path(['storage'=>$root])!==$root.'/.portal-updater')throw new RuntimeException('Private project storage changed unexpectedly.');
echo "PASS updater storage stays inside the private project independently of external user-data storage\n";
