<?php
if(PHP_SAPI!=='cli'){http_response_code(404);exit;}
return ['root_levels'=>2,'repository'=>'Wiwaltill/production-cloud','scope'=>['app/','public/','bin/','config.example.php','schema.sql','portal-version.json','.htaccess'],'protected'=>['config.local.php','storage/']];
