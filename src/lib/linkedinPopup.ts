// Dec 29 2026 (Niko): open a person's LinkedIn in a pop-up window (LinkedIn can't be shown inside the app — it blocks
// being embedded). Their profile link when we have it, else a LinkedIn people search for their name and firm.
// Opening a page only; nothing is read from LinkedIn and no messages are sent.
export function linkedinUrl(profile: string | null | undefined, name: string | null | undefined, firm?: string | null): string {
  if (profile && /^https:\/\/([a-z]+\.)?linkedin\.com\//i.test(profile)) return profile;
  return `https://www.linkedin.com/search/results/people/?keywords=${encodeURIComponent([name, firm].filter(Boolean).join(" "))}`;
}
export function openLinkedIn(profile: string | null | undefined, name: string | null | undefined, firm?: string | null) {
  const w = window.open(linkedinUrl(profile, name, firm), "nl-linkedin", "popup=yes,width=1100,height=860,noopener=no");
  if (!w) window.open(linkedinUrl(profile, name, firm), "_blank", "noopener");
}
