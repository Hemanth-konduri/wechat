import { useEffect, useState, type FormEvent } from "react";
import { CheckCircle2, ShieldCheck } from "lucide-react";
import { useAuth } from "../../context/AuthContext";
import { apiFetch, ApiError } from "../../lib/api";
import { edition } from "./Consent";

const operator=import.meta.env.VITE_LEGAL_OPERATOR || "Breev";
const email=import.meta.env.VITE_PRIVACY_EMAIL || "kondurihemanth62@gmail.com";
const pages={
  "/legal/privacy":"Privacy Policy",
  "/legal/terms":"Terms and Conditions",
  "/legal/data-request":"Privacy requests",
};
const kinds={
  delete:"Delete my account and personal data",
  withdraw:"Withdraw service consent",
  access:"Access my personal data",
  correct:"Correct or update a record",
  grievance:"Raise a privacy grievance",
  nominate:"Ask about nominating someone to exercise my rights",
};
type Kind=keyof typeof kinds;
type Receipt={id:string;kind:Kind;status:string;created_at:string;response?:string};
const path="/api/privacy/requests";
const kindHints: Record<Kind, string> = {
  delete: "Permanently close your account and erase personal records after identity verification and review.",
  withdraw: "Withdraw consent to core service data processing. Because this data is required to run your account, withdrawal may require closing your account.",
  access: "Request a summary or copy of the personal data and consent records associated with your account.",
  correct: "Ask us to update or correct inaccurate account or profile information that you cannot edit yourself.",
  grievance: "Report a privacy concern, unresolved issue, or complaint for review by our privacy team.",
  nominate: "Ask about nominating another individual to exercise your privacy rights in the event of incapacity or death.",
};
function Contact(){
  return <p>Contact the {operator} privacy &amp; grievance team through <a href="/legal/data-request">Privacy requests</a>{email && <> or email <a href={"mailto:"+email}>{email}</a></>}. Never send passwords or verification codes in a message.</p>;
}
function Policy(){
  return <>
    <p>This Privacy Policy explains how {operator} (“we”, “us”, “our”) collects, uses, stores, protects and shares personal data when you visit our website, create an account, sign in and communicate using our messaging service.</p>
    <p><strong>Optional AI assistance.</strong> When you use Bree, our server forwards your prompt and up to eight recent Bree chat messages to Google Gemini. For letter drafting, we share the paper style and, only when you opt in, the current page’s text. These requests are outside end-to-end encrypted messaging. Avoid sensitive details. Leaving Bree chat clears the conversation from the interface. Google processes requests under its <a href="https://ai.google.dev/gemini-api/terms">Gemini API terms</a>.</p>

    <h2>1. Data controller and contact</h2>
    <p>{operator} is the data fiduciary / controller responsible for your personal data under this policy. For privacy questions, rights requests or grievances, use <a href="/legal/data-request">Privacy requests</a>{email && <> or write to <a href={"mailto:"+email}>{email}</a></>}.</p>

    <h2>2. Information we collect and why</h2>
    <ul>
      <li><b>Account and identity.</b> Your email address, username, display name, password hash and email verification records let us create, authenticate, recover and secure your account. Profile photos and bios are optional and provided at your choice.</li>
      <li><b>Security and consent records.</b> We process session tokens, device labels, hashed IP addresses, public encryption keys, access timestamps, failed sign-in counters and records of the Terms and Privacy Policy versions you accept to protect accounts against abuse and document your consent.</li>
      <li><b>Communication and community features.</b> Contact lists, group and channel membership, recipient identifiers, timestamps, delivery and read receipts, encrypted message payloads and encrypted media attachments are processed to deliver your chats. When you use Stories, Channels, reactions, polls, events or location sharing, we process the content and metadata needed to display those features to your chosen audience.</li>
      <li><b>Call history.</b> To show calls in both participants’ chats, the server stores the participant and conversation IDs, call type, time, duration and outcome. Call history contains no audio or video. The caller’s disappearing-message timer also applies to these records.</li>
      <li><b>Preferences and appearance.</b> We store settings such as visibility controls (Last Seen, Online Status, Profile Photo, About, Stories, Group Invites, Live Location), chat themes and resized wallpapers so your experience stays synced across devices.</li>
      <li><b>Support, safety reports and privacy requests.</b> When you report abuse or submit a request via <a href="/legal/data-request">Privacy requests</a>, we process the category, details you submit, account reference and our review response.</li>
    </ul>

    <h2>3. End-to-end encryption and local device storage</h2>
    <p>Personal messages and supported media are end-to-end encrypted between your devices and your recipients. Account metadata (such as usernames, timestamps, group membership and settings) is stored separately so the service can route messages and enforce your privacy controls.</p>
    <p>Little Letters encrypts letter pages and attachments. We use envelope details, optional cities, delivery and opening times, secret questions and hashed answers to deliver and unlock letters. Your drafts are encrypted in this browser. Clearing site data also removes those drafts. Exported copies are outside the app’s protection.</p>
    <p>Your browser also stores local preferences and encryption keys. Clearing browser site data or switching devices without your keys may prevent you from decrypting older messages.</p>

    <h2>4. Cookies and optional activity analytics</h2>
    <p>We use one essential HTTP-only cookie, <code>wechat_refresh</code>, to keep you signed in and renew your session. It expires after the configured inactivity period (30 days by default) and is cleared when you sign out. Blocking essential cookies will prevent session renewal.</p>
    <p>We do <b>not</b> use third-party advertising cookies or cross-site trackers. Optional personal activity summaries (counting messages sent/received, media, stories and active time) are disabled by default and only recorded if you turn them on in <b>Settings → Privacy</b>. You can turn them off there at any time to stop future counting. Channels also display aggregate engagement counts.</p>

    <h2>5. Who can see your data and third-party services</h2>
    <ul>
      <li><b>Other users.</b> Contacts, group members and channel followers see your profile details, online status, stories and posts according to the visibility settings you choose. Public channels can be discovered by other users. Recipients can save or forward copies of content you share with them.</li>
      <li><b>Infrastructure providers.</b> We rely on hosting, database, media storage and email delivery providers solely to run the service, store encrypted data and send verification or privacy notification emails.</li>
      <li><b>External links and maps.</b> Opening an external link or interactive map/directions link shares your network request and any coordinates in that link with the third-party map or website provider under their own privacy policy.</li>
      <li><b>Legal compliance.</b> We may disclose limited information when required by applicable law, court order or valid legal process, or to prevent imminent harm or fraud.</li>
    </ul>

    <h2>6. Data retention and deletion</h2>
    <p>We retain your account and communication records while your account remains active so the service works as expected. Email verification and password-reset codes expire after 5 minutes. Refresh sessions expire after 30 days of inactivity or upon sign-out/revocation. Stories expire automatically after 24 hours.</p>
    <p>When you submit a deletion request, we verify your identity and review the request for scope and legal retention obligations. Limited security, audit, dispute-resolution or compliance records may be retained where required by law. Copies already held by other recipients or in encrypted backups may persist for a limited backup cycle.</p>

    <h2>7. Children’s privacy</h2>
    <p>Our service is not intended for children who cannot legally consent to data processing under applicable law. Where verifiable parental or guardian consent is required in your jurisdiction, do not register without it. If you believe a child has provided personal data without required consent, please submit a request through <a href="/legal/data-request">Privacy requests</a>.</p>

    <h2>8. Your rights and choices</h2>
    <p>You can manage visibility, read receipts, typing indicators, blocked users and optional analytics directly in <b>Settings → Privacy</b>. Through <a href="/legal/data-request">Privacy requests</a>, you may also request:</p>
    <ul>
      <li><b>Access</b> to personal data and consent records we hold about you.</li>
      <li><b>Correction</b> or updating of inaccurate records.</li>
      <li><b>Deletion</b> of your account and personal data.</li>
      <li><b>Withdrawal of consent</b> for service processing (which may require closing your account, without affecting prior lawful processing).</li>
      <li><b>Nomination</b> of another person to exercise your rights in the event of incapacity or death.</li>
      <li><b>Grievance review</b> if you have an unresolved privacy concern.</li>
    </ul>
    <Contact/>
    <p>If a grievance remains unresolved after using our internal process, you may escalate it to the Data Protection Board of India where applicable under the Digital Personal Data Protection Act, 2023, or your local data protection authority.</p>

    <h2>9. Changes to this policy</h2>
    <p>We may update this Privacy Policy from time to time. The version date at the top of this page reflects the latest revision, and we record your acceptance of the current version at registration and sign-in.</p>
  </>;
}
function Terms(){
  return <>
    <p>These Terms and Conditions (“Terms”) govern your access to and use of the messaging service provided by {operator}. Please read them together with our <a href="/legal/privacy">Privacy Policy</a> before using the service.</p>

    <h2>1. Eligibility and your account</h2>
    <p>You must be legally able to enter into these Terms in your jurisdiction. Where parental or guardian consent is required by law, you may only use the service after obtaining verifiable consent.</p>
    <p>Provide accurate account information, use an email address you control, and keep your password and email verification codes confidential. You are responsible for activity that occurs under your signed-in sessions. Sign out or revoke unfamiliar sessions in <b>Settings → Linked Devices</b> if you suspect unauthorized access.</p>

    <h2>2. Acceptable use</h2>
    <p>Treat other people and the platform with respect. You agree not to:</p>
    <ul>
      <li>Impersonate another person, misrepresent your identity or harass, threaten or stalk others.</li>
      <li>Send spam, unsolicited bulk messages, phishing links or malware.</li>
      <li>Share unlawful, defamatory, infringing or non-consensual content.</li>
      <li>Probe, scrape, reverse-engineer, bypass access controls or disrupt the availability or security of the service.</li>
    </ul>
    <p>You can block users or report abuse directly from within the app.</p>

    <h2>3. Your content and permissions</h2>
    <p>You retain ownership and all rights to the messages, photos, videos, voice notes, stories, channel posts, polls and files you share. To operate the service, you grant {operator} a limited, non-exclusive license to store, encrypt, transmit and display your content solely as needed to deliver the features and audiences you select.</p>
    <p>Share only content you have the right to share. Remember that public channels and content saved or forwarded by recipients may travel beyond your original audience.</p>

    <h2>4. Service availability and account closure</h2>
    <p>We may update, modify or temporarily suspend features for maintenance, security or improvements. We may restrict or terminate access if an account violates these Terms, creates a security risk or is required to be restricted by law.</p>
    <p>You should keep your own copies of important messages or files. You may stop using the service or <a href="/legal/data-request">request account deletion</a> at any time. Nothing in these Terms limits non-waivable statutory rights you have under applicable law.</p>

    <h2>5. Disclaimers and limitation of liability</h2>
    <p>To the fullest extent permitted by law, the service is provided on an “as is” and “as available” basis without warranties of uninterrupted availability or error-free operation. {operator} is not liable for indirect, incidental or consequential damages, or for loss of data caused by clearing local browser keys or third-party network failures.</p>

    <h2>6. Changes and questions</h2>
    <p>We update the version date when these Terms change and record your acceptance of the current version at registration and sign-in. Continued use after updated Terms take effect constitutes acceptance of the revised Terms.</p>
    <Contact/>
  </>;
}

function Requests(){
  const {user}=useAuth();
  const [kind,setKind]=useState<Kind>("delete");
  const [rows,setRows]=useState<Receipt[]>([]);
  const [busy,setBusy]=useState(false);
  const [error,setError]=useState("");
  const [receipt,setReceipt]=useState("");
  useEffect(()=>{
    if(!user)return;
    let live=true;
    apiFetch<Receipt[]>(path).then(items=>{if(live)setRows(items)})
      .catch(()=>{if(live)setError("Could not load prior requests. Try reloading this page.")});
    return ()=>{live=false};
  },[user]);
  async function submit(event:FormEvent<HTMLFormElement>){
    event.preventDefault();
    if(busy)return;
    const form=event.currentTarget;
    const fields=new FormData(form);
    setBusy(true);setError("");setReceipt("");
    try {
      const saved=await apiFetch<Receipt>(user?path:"/api/auth/privacy-request",{method:"POST",body:JSON.stringify({
        kind,details:fields.get("details"),password:fields.get("password"),
        confirmed:fields.has("confirm"),...(!user?{username:fields.get("username")}:{})
      })},false);
      setReceipt(saved.id);
      if(user)setRows(prev=>[saved,...prev.filter(row=>row.id!==saved.id)]);
      form.reset();setKind("delete");
    } catch(err){
      setError(err instanceof ApiError?err.message:"Could not send your request. Try again.");
    } finally {setBusy(false)}
  }
  return <>
    <p>Submit a request to the privacy team. Deletion is reviewed before any records are removed. Some records may need to be retained by law. Withdrawal of service consent may require account closure.</p>
    <p>{user?<>Submitting for <b>@{user.username}</b>. Check the status of recent requests below.</>:<>Verify your account here without signing in or accepting new terms. <a href="/auth/login?next=%2Flegal%2Fdata-request">Sign in to see your request history.</a></>}</p>
    <form className="policy-form" onSubmit={submit}>
      <fieldset disabled={busy}>
        <label>Request type<select value={kind} onChange={e=>setKind(e.target.value as Kind)}>
          {Object.entries(kinds).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select></label>
        <p style={{margin:"-4px 0 0",fontSize:"14px",color:"#3b5b54"}}>{kindHints[kind]}</p>
        <label>Details (optional)<textarea name="details" maxLength={1000} placeholder="Describe your request. Leave out passwords, codes and identity documents."/></label>
        {!user && <label>Username<input name="username" autoComplete="username" required maxLength={64}/></label>}
        <label>Current password<input type="password" required name="password" autoComplete="current-password" maxLength={256}/></label>
        {!user && <a href="/auth/forgot-password">Forgot password?</a>}
        <div className="policy-checks"><label key={kind}><input type="checkbox" name="confirm" required/>I confirm this request for my account and understand it will be reviewed.</label></div>
        <button>{busy?"Submitting…":"Submit request"}</button>
      </fieldset>
    </form>
    {error && <p role="alert">{error}</p>}
    {receipt && <div className="policy-receipt" role="status"><CheckCircle2/>Request received for review. Save your reference number <b>{receipt}</b>.</div>}
    {email && <p>Having trouble with your account? Email <a href={"mailto:"+email}>{email}</a>.</p>}
    {user && rows.length>0 && <><h2>Recent requests</h2>{rows.map(item=><div className="policy-receipt" key={item.id}>
      <strong>{kinds[item.kind]} · {item.status}</strong>
      <div>{new Date(item.created_at).toLocaleDateString()} · {item.id}</div>
      {item.response && <p>{item.response}</p>}
    </div>)}</>}
  </>;
}
export default function PrivacyPage({route}:{route:keyof typeof pages}){
  const {user}=useAuth();
  useEffect(()=>{
    document.title=`${pages[route]} · ${operator}`;
  },[route]);
  return <main className="policy-page">
    <header><a href={user?"/app/chats":"/"}><img width="42" src="/sunny.svg" alt=""/>Breev</a><a href={user?"/app/chats":"/"}>{user?"Back to chats":"Back home"}</a></header>
    <article>
      <ShieldCheck size={40}/>
      <h1>{pages[route]}</h1>
      {route!=="/legal/data-request" && <small>Version {edition} · {operator}</small>}
      <nav>{Object.entries(pages).map(([url,label])=><a key={url} href={url} aria-current={url===route?"page":undefined}>{label}</a>)}</nav>
      {route==="/legal/privacy"?<Policy/>:route==="/legal/terms"?<Terms/>:<Requests/>}
    </article>
  </main>
}
