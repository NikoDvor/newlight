// Privacy policy (Dec 28 2026, Niko): needed for Google's and Microsoft's "Connect Calendar" review; linked from the
// home page footer. Plain words. Draft for review by NewLight's attorney before the Google submission.
export default function PrivacyPolicy() {
  const h = "mt-6 text-lg font-semibold text-white";
  return (
    <div className="min-h-screen bg-[#030608] px-5 py-10 text-white/80">
      <div className="mx-auto max-w-3xl text-sm leading-relaxed">
        <h1 className="text-2xl font-bold text-white">Privacy Policy</h1>
        <p className="mt-1 text-white/50">NewLight Marketing (Vivid Virtual Creations LLC) · Last updated December 28, 2026</p>
        <p className="mt-4">This policy explains what this app collects, why, and how it's protected. It covers the app at newlight-app.com and the apps it runs for our client firms under their own names.</p>
        <h2 className={h}>What we collect</h2>
        <ul className="ml-5 mt-2 list-disc space-y-1">
          <li>Account details: name, work email, mobile number and job title, used to sign you in and send sign-in codes.</li>
          <li>The work you do in the app: leads, notes, meetings, calls, messages and records your firm keeps.</li>
          <li>Technical details: sign-in times, device and browser type, and error reports, used to keep the app safe and working.</li>
        </ul>
        <h2 className={h}>Google and Microsoft calendar data ("Connect Calendar")</h2>
        <p className="mt-2">If you choose to connect your Google Calendar or Microsoft 365 / Outlook calendar, the app:</p>
        <ul className="ml-5 mt-2 list-disc space-y-1">
          <li>adds, moves and removes the meetings that you book in this app, in your calendar;</li>
          <li>reads only the times you are busy (start and end) so people can't book you when you're busy. It does not read or keep the titles, descriptions, attendees or contents of your other events.</li>
        </ul>
        <p className="mt-2">We use this data only to provide these two features to you. We do not sell it, use it for advertising, use it to train AI models, or let anyone read it except as needed to provide the feature, for security, or as required by law. Access tokens are stored encrypted on our servers and are never shown in the app. You can disconnect at any time in My calendar → Settings or My Profile; disconnecting deletes your stored tokens and busy times.</p>
        <p className="mt-2">Our use and transfer of information received from Google APIs follows the Google API Services User Data Policy, including the Limited Use requirements.</p>
        <h2 className={h}>How we share data</h2>
        <p className="mt-2">We use service providers to run the app (hosting and database, email and text delivery, video meetings, payments). They process data only for us. A firm's data is visible to that firm's own people and to NewLight staff who support it. We don't sell personal information.</p>
        <h2 className={h}>Keeping it safe</h2>
        <p className="mt-2">Data is encrypted in transit, each firm's records are kept separate and checked daily, sign-in needs a one-time code, and records are kept as long as the firm's rules require (often six years for financial firms), then deleted.</p>
        <h2 className={h}>Your choices</h2>
        <p className="mt-2">You can ask to see, correct or delete your information, and firms can download all their data from Settings. Email team@newlightgen.com or call (805) 836-3557.</p>
      </div>
    </div>
  );
}
