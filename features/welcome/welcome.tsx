import type { Auth } from "@/features/auth/auth";
import SignInForm from "@/features/auth/form";
import { focus, Over } from "@/features/legal/card";
import { SYNC_PURPOSE } from "@/features/plist/words";
import { enough, pickedLine } from "@/features/start/chosen";
import KindList from "@/features/start/kind-list";
import { useChosen } from "@/features/start/use-chosen";
import { usePhone } from "@/shared/hooks/phone";
import { Btn } from "@/shared/ui";
import type { Step } from "./steps";
import { finish, kindsDone } from "./use-steps";
import "./welcome.css";

function KindsStep({ auth }: { auth: Auth }) {
  const chosen = useChosen();
  const phone = usePhone();
  const next = () => kindsDone(auth);
  return (
    <section className="welcome-card" role="dialog" aria-labelledby="welcome-title" aria-describedby="welcome-text" tabIndex={-1} ref={focus}>
      <div className="welcome-body">
        <h2 id="welcome-title">What do you like?</h2>
        <p id="welcome-text">Pick at least 3, and Jubeline shows you their newest videos.</p>
        <KindList />
      </div>
      <div className="welcome-foot">
        <p>
          <strong role="status">{pickedLine(chosen)}</strong>
          <small>You can also choose later {phone ? "on the Home page" : "on the Search page"}.</small>
        </p>
        <div>
          <Btn onClick={next}>Not now</Btn>
          <Btn className="solid" disabled={!enough(chosen)} onClick={next}>
            Continue
          </Btn>
        </div>
      </div>
    </section>
  );
}

function SignInStep({ auth }: { auth: Auth }) {
  const skip = () => {
    auth.cancelBrowser(); // a sign-in left open in the browser must not switch accounts later
    finish();
  };
  return (
    <section
      className="welcome-card welcome-sign-in"
      role="dialog"
      aria-labelledby="welcome-title"
      aria-describedby="welcome-text"
      tabIndex={-1}
      ref={focus}
    >
      <div className="welcome-body">
        <h2 id="welcome-title">Sign in to sync</h2>
        <p id="welcome-text">{SYNC_PURPOSE} You can also sign in later.</p>
        <SignInForm auth={auth} />
      </div>
      <div className="welcome-foot">
        <div>
          <Btn onClick={skip}>Continue without signing in</Btn>
        </div>
      </div>
    </section>
  );
}

/** The questions for new people, over the sleeping player like the card before them (features/legal/card.tsx). */
export default function Welcome({ step, auth }: { step: Step; auth: Auth }) {
  return <Over className="welcome">{step === "kinds" ? <KindsStep auth={auth} /> : <SignInStep auth={auth} />}</Over>;
}
