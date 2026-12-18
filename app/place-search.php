<?php
declare(strict_types=1);

function place_search_query(mixed $value): string {
    if (!is_string($value)) throw new InvalidArgumentException('Bitte einen Ort oder eine Adresse eingeben.');
    $query=trim($value);
    if (!preg_match('/^.{3,200}$/usD',$query) || strlen($query)>800) throw new InvalidArgumentException('Bitte 3 bis 200 Zeichen für die Ortssuche eingeben.');
    return $query;
}
function place_search_results(array $payload): array {
    if (!is_array($payload['features'] ?? null)) throw new RuntimeException('Die Ortssuche hat eine ungültige Antwort geliefert.');
    $results=[];$seen=[];
    foreach(array_slice($payload['features'],0,6) as $feature) {
        $p=$feature['properties']??[];if(!is_array($p))continue;
        $text=static fn(string $name): string => is_string($p[$name]??null)?trim($p[$name]):'';
        $name=$text('name');$street=trim($text('street').' '.$text('housenumber'));
        $city=trim($text('postcode').' '.($text('city')?:$text('town')?:$text('village')?:$text('county')));
        $parts=[];if($name!=='')$parts[]=$name;if($street!==''&&$street!==$name)$parts[]=$street;if($city!==''&&$city!==$name)$parts[]=$city;if($text('country')!=='')$parts[]=$text('country');
        $label=implode(', ',$parts);
        // Match the existing location column/form byte limit without breaking UTF-8.
        if(!preg_match('//u',$label))continue;
        $short='';foreach(preg_split('//u',$label,-1,PREG_SPLIT_NO_EMPTY) as $character){if(strlen($short.$character)>200)break;$short.=$character;}
        if($short!==''&&!isset($seen[$short])){$results[]=['label'=>$short];$seen[$short]=true;}
    }
    return $results;
}
function place_search(string $query): array {
    $query=place_search_query($query);
    $url='https://photon.komoot.io/api/?limit=6&lang=de&q='.rawurlencode($query);
    $raw='';
    if(function_exists('curl_init')) {
        $curl=curl_init($url);
        curl_setopt_array($curl,[CURLOPT_FOLLOWLOCATION=>false,CURLOPT_PROTOCOLS=>CURLPROTO_HTTPS,CURLOPT_TIMEOUT=>7,CURLOPT_CONNECTTIMEOUT=>3,CURLOPT_SSL_VERIFYPEER=>true,CURLOPT_SSL_VERIFYHOST=>2,CURLOPT_HTTPHEADER=>['Accept: application/json'],CURLOPT_USERAGENT=>'ProductionCloud/1.0',CURLOPT_WRITEFUNCTION=>static function($handle,string $chunk)use(&$raw):int{if(strlen($raw)+strlen($chunk)>1024*1024)return 0;$raw.=$chunk;return strlen($chunk);}]);
        $ok=curl_exec($curl);$status=(int)curl_getinfo($curl,CURLINFO_RESPONSE_CODE);curl_close($curl);
        if($ok===false||$status!==200)throw new RuntimeException('Ortssuche gerade nicht erreichbar. Du kannst den Ort weiterhin selbst eingeben.');
    } elseif(filter_var(ini_get('allow_url_fopen'),FILTER_VALIDATE_BOOLEAN)) {
        $context=stream_context_create(['http'=>['timeout'=>7,'follow_location'=>0,'ignore_errors'=>true,'header'=>"Accept: application/json\r\nUser-Agent: ProductionCloud/1.0\r\n"],'ssl'=>['verify_peer'=>true,'verify_peer_name'=>true]]);
        $stream=@fopen($url,'rb',false,$context);
        if(!$stream)throw new RuntimeException('Ortssuche gerade nicht erreichbar. Du kannst den Ort weiterhin selbst eingeben.');
        try{$raw=stream_get_contents($stream,1024*1024+1);$meta=stream_get_meta_data($stream);}
        finally{fclose($stream);}
        $headers=$meta['wrapper_data']??[];
        if(!preg_match('~^HTTP/\S+ 200(?: |$)~',$headers[0]??'')||$raw===false||strlen($raw)>1024*1024||!empty($meta['timed_out']))throw new RuntimeException('Ortssuche gerade nicht erreichbar. Du kannst den Ort weiterhin selbst eingeben.');
    } else throw new RuntimeException('Die Ortssuche benötigt PHP-cURL oder ausgehende HTTPS-Verbindungen. Du kannst den Ort weiterhin selbst eingeben.');
    $payload=json_decode($raw,true);
    if(!is_array($payload))throw new RuntimeException('Die Ortssuche hat eine ungültige Antwort geliefert.');
    return place_search_results($payload);
}
function place_search_route(?array $user): never {
    try {
        if(!$user)fail(401,'Bitte zuerst anmelden.');
        require_editor($user);
        if($user['must_change_password'])fail(403,'Bitte zuerst das Passwort ändern.');
        if(($_SERVER['REQUEST_METHOD']??'')!=='GET')fail(405,'Die Ortssuche erwartet eine GET-Anfrage.');
        $query=place_search_query($_GET['q']??'');
        $now=time();$rate=$_SESSION['place_search_rate']??['start'=>$now,'count'=>0];if($rate['start']<$now-60)$rate=['start'=>$now,'count'=>0];
        if($rate['count']>=45)fail(429,'Bitte kurz warten, bevor du weitere Orte suchst.');
        $rate['count']++;$_SESSION['place_search_rate']=$rate;
        // Searching must not block concurrent saves/uploads in the same PHP session.
        session_write_close();
        json_response(['ok'=>true,'results'=>place_search($query)]);
    }catch(Throwable $error){
        $code=$error instanceof DomainException?$error->getCode():($error instanceof InvalidArgumentException?422:502);
        json_response(['ok'=>false,'message'=>$error->getMessage()],$code);
    }
}
