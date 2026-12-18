<?php
function run_production_status_checks(): void {
    db()->beginTransaction();
    try {
        $ids=[];
        foreach ([['planning','2026-12-18','2026-12-18','running'],['confirmed','2026-12-19','2026-12-20','confirmed'],['running','2026-12-16','2026-12-17','completed'],['archived','2026-12-16','2026-12-17','archived'],['completed','2026-12-19','2026-12-20','completed'],['planning',null,null,'planning'],['confirmed','2026-12-17',null,'running']] as [$status,$start,$end,$expected]) {
            query('INSERT INTO productions (title, status, start_date, end_date, notes, rider, created_by) VALUES (?, ?, ?, ?, ?, ?, 1)', ['Date automation',$status,$start,$end,'Retained notes','Retained technical notes']);
            $ids[(int)db()->lastInsertId()]=$expected;
        }
        sync_production_statuses('2026-12-18');
        foreach($ids as $id=>$expected){$p=one('SELECT * FROM productions WHERE id = ?',[$id]);verify($p['status']===$expected && $p['notes']==='Retained notes' && $p['rider']==='Retained technical notes','Date sync changes only intended production status: '.$expected);}
        verify(sync_production_statuses('2026-12-18')===0,'Repeating same-day status synchronization does not rewrite records');
    } finally {db()->rollBack();}
}
