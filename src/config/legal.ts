// DRAFT legal text. Every [PLACEHOLDER] must be filled by the publisher and the whole text
// reviewed by a qualified lawyer before release. Nothing here is an approved policy.
export const LEGAL_BANNER = 'DRAFT — not reviewed by a lawyer, not final. Items in [BRACKETS] are placeholders to be completed by the publisher.';

export interface Section { h: string; p: string[] }

export const PRIVACY: Section[] = [
  { h: 'What this game stores', p: ['PANIC ROOM stores your progress ON YOUR DEVICE (browser local storage): a randomly generated guest ID, your nickname and avatar, selected character, level records (time, score, deaths, stars), achievements and settings.', 'No account, e-mail address, phone number, location, contacts, camera or microphone access is requested.'] },
  { h: 'Guest ID', p: ['A random guest ID is generated locally the first time you play. It is not derived from your device or identity. It is not sent anywhere in this version.'] },
  { h: 'Analytics and crash reports', p: ['This version contains NO analytics, advertising or crash-reporting code, and makes no network requests during gameplay. [PUBLISHER: update this section before adding any analytics or crash reporting.]'] },
  { h: 'Future accounts and cloud sync', p: ['If accounts, cloud saves or leaderboards are added later (planned: Supabase), this policy will be updated first and you will be asked before any data leaves your device. Scores for any global leaderboard would be validated on a server.'] },
  { h: 'Third-party services', p: ['Hosting: [HOSTING PROVIDER, e.g. Vercel] may process standard web-server logs (IP address, user agent) when you load the game. Android package: [DISTRIBUTION STORE] has its own policy.'] },
  { h: 'Retention and deletion', p: ['Your data lives only in your browser/app storage. Use Settings → Data → Reset progress, clear site data, or uninstall the app to delete it.'] },
  { h: "Children's privacy", p: ['The game does not knowingly collect personal information from anyone, including children. [PUBLISHER: confirm age rating and any COPPA/GDPR-K obligations for your target markets.]'] },
  { h: 'Contact', p: ['[CONTACT EMAIL — NOT YET SET]   [LEGAL ENTITY NAME AND ADDRESS — NOT YET SET]'] },
];

export const TERMS: Section[] = [
  { h: 'Licence', p: ['You are granted a personal, non-exclusive, non-transferable licence to play PANIC ROOM for non-commercial entertainment. [PUBLISHER: confirm licence wording.]'] },
  { h: 'Acceptable use and conduct', p: ['Do not reverse-engineer, redistribute, or abuse the game or any future online service. Nicknames must not be offensive or impersonate others.'] },
  { h: 'Cheating and score manipulation', p: ['Local records are for your own enjoyment and are not verified. Future global leaderboards will use server-side validation; tampered or impossible submissions may be removed and accounts restricted.'] },
  { h: 'Intellectual property', p: ['PANIC ROOM, its procedural art, code and audio are owned by [RIGHTS HOLDER — NOT YET SET]. The game is an original work and does not use another game’s levels, characters or branding.'] },
  { h: 'Accounts, virtual items, advertising', p: ['No accounts, purchases or advertising exist in this version. If cosmetic items or optional rewarded ads are introduced, they will never sell gameplay advantages and these terms will be updated first.'] },
  { h: 'Availability and liability', p: ['The game is provided "as is" without warranty. To the extent permitted by law, the publisher is not liable for loss of progress or indirect damages. [LAWYER: jurisdiction-specific wording required.]'] },
  { h: 'Changes', p: ['These terms may change; the version shipped with each update applies. [Effective date: NOT YET SET]'] },
  { h: 'Contact', p: ['[CONTACT EMAIL — NOT YET SET]'] },
];
