<?php

use Illuminate\Foundation\Application;
use Illuminate\Http\Request;

define('LARAVEL_START', microtime(true));

// Determine if the application is in maintenance mode...
if (file_exists($maintenance = __DIR__.'/../storage/framework/maintenance.php')) {
    require $maintenance;
}

// Register the Composer autoloader...
require __DIR__.'/../vendor/autoload.php';

// Ensure shared Apache/mod_php workers always load this app's .env instead of inheriting another vhost's env vars
if (file_exists(__DIR__.'/../.env') && class_exists(\Dotenv\Dotenv::class)) {
    \Dotenv\Dotenv::createMutable(dirname(__DIR__))->safeLoad();
}

// Bootstrap Laravel and handle the request...
/** @var Application $app */
$app = require_once __DIR__.'/../bootstrap/app.php';

$app->handleRequest(Request::capture());
