import type { AccountState } from '../account';

interface PinReviewProps {
  pins: AccountState['review'];
  onResolve: (region: string, line: string, keep: boolean) => void;
}

export function PinReview({ pins, onResolve }: PinReviewProps) {
  return (
    <section className="rough">
      <p><strong>Review offline pin changes</strong>These lines are in your account but missing here. You may have unpinned them offline or added them on another device. Choose which to keep before syncing.</p>
      {pins.map(({ region, line }) => {
        const label = `${line.replace(':', ' ')} (${region})`;

        return (
          <div className="pin-choice" key={`${region}:${line}`}>
            <span>{label}</span>
            <button type="button" className="link-button" aria-label={`Keep ${label}`} onClick={() => onResolve(region, line, true)}>Keep</button>
            <button type="button" className="link-button" aria-label={`Unpin ${label}`} onClick={() => onResolve(region, line, false)}>Unpin</button>
          </div>
        );
      })}
    </section>
  );
}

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
