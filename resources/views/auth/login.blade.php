@extends('layouts.app')

@section('content')
  <main class="full">
    <div>
      <h1>Keep your pins on every device</h1>
      <p>You sign in with your account at the identity provider, then come back here.</p>
    </div>
    <div class="full-actions">
      <a class="big big-main" href="{{ route('oauth.redirect', array_filter(['redirect' => request()->query('redirect')], 'is_string')) }}">Continue to sign in</a>
      <a class="big" href="/">Go on without signing in</a>
      <div>
        <a href="{{ $switchAccountUrl }}" rel="nofollow noreferrer" class="link-button" aria-describedby="switch-account-help">Use another account</a>
        <div><small id="switch-account-help">This signs you out of the identity provider in this browser before you sign in again.</small></div>
      </div>
    </div>
  </main>
@endsection
