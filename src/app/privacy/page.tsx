export const metadata = { title: "Privacy policy" };

export default function PrivacyPage() {
  return (
    <main className="mx-auto max-w-2xl px-6 py-12 text-ink-950">
      <h1 className="font-serif text-3xl">Privacy policy</h1>
      <p className="mt-1 text-sm text-ink-400">Cabarrus Municipal Intelligence · last updated December 16, 2026</p>
      <div className="mt-8 space-y-5 text-sm leading-relaxed">
        <p>
          Cabarrus Municipal Intelligence is a private tool used by one person, its owner. It collects public documents published by the
          Town of Harrisburg and Cabarrus County, North Carolina, and summarizes them for the owner. There are no other user accounts.
        </p>
        <h2 className="font-serif text-xl">Google account access</h2>
        <p>
          The owner may connect their own Google account so the tool can send them email. The only Gmail permission requested is
          <strong> gmail.send</strong> (send email on the owner&apos;s behalf), plus the account&apos;s email address to show which account is connected.
          The tool cannot read, search, delete or change any email.
        </p>
        <p>
          The permission is used only to email the owner their own daily briefing and alerts. The resulting authorization token is stored
          encrypted (AES-256-GCM) in the tool&apos;s private database and is never shown in a browser or shared. The owner can disconnect at any
          time at <a className="underline" href="https://myaccount.google.com/permissions">myaccount.google.com/permissions</a>.
        </p>
        <p>
          Use of information received from Google APIs follows the{" "}
          <a className="underline" href="https://developers.google.com/terms/api-services-user-data-policy">Google API Services User Data Policy</a>,
          including its Limited Use requirements. Google user data is not used for advertising, not sold, not shared with anyone, and not
          used to train AI models.
        </p>
        <h2 className="font-serif text-xl">Other data</h2>
        <p>
          The tool stores public government documents, its own analysis of them, and a sign-in audit log (time and IP address of sign-in
          attempts) for security. It uses one sign-in cookie and no tracking or analytics. Data is hosted on Vercel and Neon in the United States.
        </p>
        <h2 className="font-serif text-xl">Contact</h2>
        <p>Questions about this tool can be sent to its owner at the developer contact address shown on its Google sign-in screen.</p>
      </div>
    </main>
  );
}
