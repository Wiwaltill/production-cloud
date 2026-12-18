<?php
declare(strict_types=1);
if (PHP_SAPI !== 'cli') { http_response_code(404); exit; }
require dirname(__DIR__) . '/app/core.php';
try { echo sync_production_statuses() . " Produktionsstatus aktualisiert.\n"; }
catch (Throwable $error) { fwrite(STDERR, "Statusaktualisierung fehlgeschlagen: " . $error->getMessage() . "\n"); exit(1); }
