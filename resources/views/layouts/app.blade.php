<!DOCTYPE html>
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>{{ config('app.name') }}</title>
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#14181B">
    <link rel="icon" href="/icons/icon-192.png" type="image/png">
    @vite('resources/css/nearby.css')
  </head>
  <body>
    @yield('content')
  </body>
</html>
