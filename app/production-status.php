<?php
declare(strict_types=1);

function production_today(?DateTimeImmutable $now = null): string {
    return ($now ?? new DateTimeImmutable('now'))->setTimezone(new DateTimeZone('Europe/Berlin'))->format('Y-m-d');
}
function dated_production_status(string $status, ?string $start, ?string $end, ?string $today = null): string {
    // Date automation advances the lifecycle; explicit completion and archiving are preserved.
    if (!in_array($status, ['planning', 'confirmed', 'running'], true)) return $status;
    $today ??= production_today();
    if ($end && $end < $today) return 'completed';
    if ($start && $start <= $today) return 'running';
    return $status;
}
function sync_production_statuses(?string $today = null): int {
    $today ??= production_today();
    return query("UPDATE productions SET status = CASE WHEN end_date IS NOT NULL AND end_date < ? THEN 'completed' ELSE 'running' END WHERE status IN ('planning', 'confirmed', 'running') AND ((end_date IS NOT NULL AND end_date < ?) OR (status IN ('planning', 'confirmed') AND start_date IS NOT NULL AND start_date <= ?))", [$today, $today, $today])->rowCount();
}
