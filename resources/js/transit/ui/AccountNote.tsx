import type { AccountState } from '../account';

/** Under the pinned lines. Nothing shows until sign-in is set up and the server has answered. */
export function AccountNote({ account }: { account: AccountState }) {
  if (account.user !== null) {
    return (
      <form className="account" method="post" action="/logout">
        <input type="hidden" name="_token" value={account.csrf} />
        <span>{account.pending ? 'Waiting to sync pins with your account.' : `Pins are saved to your account, ${account.user.name}.`}</span>
        <button type="submit" className="link-button">Sign out</button>
      </form>
    );
  }
  if (account.signInUrl === null) return null;

  return <p className="account"><span>Pins are saved on this device.</span><a className="link-button" href={account.signInUrl}>Sign in to use them everywhere</a></p>;
}
