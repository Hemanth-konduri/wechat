import { useState } from "react";
import "./privacy.css";

export const edition = "2026-12-17";
export function useAgreement(){
  const [terms,setTerms]=useState(false);
  const [service,setService]=useState(false);
  const acceptance={termsAccepted:terms, serviceConsent:service, termsVersion:edition, privacyVersion:edition};
  const controls=<div className="policy-checks">
    <label><input required type="checkbox" checked={terms} onChange={e=>setTerms(e.target.checked)}/>
      <span>I agree to the <a target="_blank" rel="noopener" href="/legal/terms">Terms and Conditions</a>.</span>
    </label>
    <label><input required type="checkbox" checked={service} onChange={e=>setService(e.target.checked)}/>
      <span>I consent to the use of my profile, email, device and chat data to run and secure my account and deliver messages as described in the <a target="_blank" rel="noopener" href="/legal/privacy">Privacy Policy</a>.</span>
    </label>
    <small>Essential cookies keep you signed in. Activity analytics are optional and off by default.</small>
  </div>;
  return {acceptance,controls,accepted:terms && service};
}
export type Acceptance=ReturnType<typeof useAgreement>["acceptance"];
