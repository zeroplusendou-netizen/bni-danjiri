<?php
declare(strict_types=1);
// Pure policy module: no credentials, live records or network side effects.
function visitor_weekly_policy(DateTimeImmutable $now, array $schedule, array $counts, int $target = 3): array {
    $now = $now->setTimezone(new DateTimeZone('Asia/Tokyo'));
    $start = $now->modify('monday this week')->setTime(0,0);
    $end = $start->modify('+7 days');
    $events = [];
    foreach ($schedule as $date => $type) {
        if ($date >= $start->format('Y-m-d') && $date < $end->format('Y-m-d')) {
            $events[$date] = $type;
        }
    }
    ksort($events);
    if (!$events) return ['status'=>'schedule_unconfirmed','send'=>false];
    $out = [];
    foreach ($events as $date => $type) {
        if ($type !== 'regular') {
            $out[] = ['date'=>$date,'status'=>'special','type'=>$type];
            continue;
        }
        // Missing data must never be treated as zero visitors.
        if (!array_key_exists($date,$counts) || !is_int($counts[$date]) || $counts[$date]<0) {
            return ['status'=>'data_unavailable','send'=>false];
        }
        $n=$counts[$date];
        $out[]=['date'=>$date,'status'=>$n===0?'zero':($n<$target?'below_target':'target_met'),'count'=>$n,'target'=>$target,'remaining'=>max(0,$target-$n)];
    }
    return ['status'=>'ready','send'=>true,'events'=>$out];
}
