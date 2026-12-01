<?php
declare(strict_types=1);
// Fake local sendmail for the isolated HTTP suite; never sends any email.
if (PHP_SAPI !== 'cli' || $argc !== 2) exit(1);
file_put_contents($argv[1], json_encode(stream_get_contents(STDIN), JSON_THROW_ON_ERROR) . "\n", FILE_APPEND | LOCK_EX);
chmod($argv[1], 0600);
