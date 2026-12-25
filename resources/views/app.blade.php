<!DOCTYPE html>
{{-- The same for everyone, so the service worker can keep it: nothing here depends on who is signed in. --}}
<html lang="en">
  <head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
    <title>{{ config('app.name') }}</title>
    <meta name="description" content="Live Muni, BART and Caltrain times for the stops closest to you.">
    <meta name="color-scheme" content="light dark">
    <meta name="theme-color" content="#14181B">
    <link rel="manifest" href="/manifest.webmanifest">
    <link rel="icon" href="/icons/icon-192.png" type="image/png">
    <link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">
    <meta name="apple-mobile-web-app-title" content="{{ config('app.name') }}">
    <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
    @viteReactRefresh
    @vite(['resources/css/nearby.css', 'resources/js/nearby.tsx'])
  </head>
  <body>
    <div id="app"></div>
    <noscript>This app needs JavaScript to work out what is near you.</noscript>
  </body>
</html>
