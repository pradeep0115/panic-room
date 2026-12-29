// Production legal policies for PANIC ROOM (Web & Google Play Android).
export const LEGAL_EFFECTIVE_DATE = 'December 29, 2026';
export const PUBLISHER_NAME = 'Pradeep (pradeep0115)';
export const SUPPORT_EMAIL = 'pg5890168@gmail.com';
export const LEGAL_BANNER = `Effective ${LEGAL_EFFECTIVE_DATE} · Published by ${PUBLISHER_NAME} · Contact: ${SUPPORT_EMAIL}`;

export interface Section { h: string; p: string[] }

export const PRIVACY: Section[] = [
  {
    h: 'Summary — Zero Personal Data Collection',
    p: [
      'PANIC ROOM is an offline-first 3D trap-survival game. We do not collect, transmit, sell, or share personal information, device identifiers, analytics, crash logs, location data, or advertising IDs.',
      'No account registration, e-mail address, phone number, camera, microphone, or contacts permission is requested or required to play.',
    ],
  },
  {
    h: 'Data stored locally on your device',
    p: [
      'Your game progress is stored strictly on your own device (using browser/app local storage): a locally generated random guest ID, your chosen display nickname and badge colour, selected avatar/skin, level completion times, scores, stars, best-run ghost paths, achievements, play-token timer, and graphics/audio settings.',
      'This data never leaves your device and is not accessible to the publisher or any third party.',
    ],
  },
  {
    h: 'Optional Global Leaderboards & Cloud Sync Codes',
    p: [
      'When online and enabled (Settings → Data → Global Leaderboards), PANIC ROOM submits only your anonymous random guest ID, chosen display nickname, badge index, and gameplay scores/times to our Cloudflare D1 leaderboard database.',
      'If you voluntarily use Cloud Save Sync, your local game save is stored under a randomly generated 8-character transfer code so you can restore progress across Web and Android. No email, password, or personal identity is ever collected or linked.',
    ],
  },
  {
    h: 'Analytics, advertising, and third-party SDKs',
    p: [
      'PANIC ROOM contains no third-party advertising SDKs, no tracking pixels, no behavioural analytics, and no telemetry. All 100 campaign levels, Daily Challenges, and Endless Survival run completely offline.',
    ],
  },
  {
    h: 'Platform and hosting services',
    p: [
      'When you access the web version hosted on Cloudflare Workers, Cloudflare may process standard transient HTTP connection logs (such as IP address and user agent) strictly for security and delivery in accordance with Cloudflare’s privacy policy.',
      'When you download or update the Android app through Google Play, Google Play processes download, billing, and platform diagnostics under Google’s Privacy Policy.',
    ],
  },
  {
    h: 'Data retention and deletion',
    p: [
      'Because all game data is stored locally on your device, you have complete control over it at any time. You can erase all saved progress permanently from Settings → Data → Reset all progress, by clearing the app’s storage in Android Settings, or by uninstalling the app.',
    ],
  },
  {
    h: "Children's privacy",
    p: [
      'PANIC ROOM does not knowingly collect personal information from anyone, including children under 13 (or the applicable age of digital consent in your region).',
    ],
  },
  {
    h: 'Changes & Contact',
    p: [
      'If a future update introduces optional online features (such as cloud sync or global leaderboards), this Privacy Policy will be updated before any data leaves your device.',
      `For privacy questions or support, contact ${PUBLISHER_NAME} at ${SUPPORT_EMAIL}.`,
    ],
  },
];

export const TERMS: Section[] = [
  {
    h: 'Licence',
    p: [
      `PANIC ROOM is licensed, not sold, to you by ${PUBLISHER_NAME} for personal, non-commercial entertainment on supported web browsers and Android devices.`,
    ],
  },
  {
    h: 'Acceptable use',
    p: [
      'You agree not to redistribute, resell, reverse-engineer, or misrepresent PANIC ROOM as your own work. Local nicknames are stored solely on your device.',
    ],
  },
  {
    h: 'Content notice (suspense & visual effects)',
    p: [
      'PANIC ROOM includes 10 optional atmospheric HORROR levels featuring darkness, startling audio cues, and screen flashes. You can soften or disable horror effects, screen shake, and flashing at any time under Settings → Controls / Accessibility.',
    ],
  },
  {
    h: 'Intellectual property',
    p: [
      `All original code, 100 level designs, procedural 3D/2D artwork, and synthesised audio in PANIC ROOM are owned by ${PUBLISHER_NAME}.`,
    ],
  },
  {
    h: 'Purchases & virtual tokens',
    p: [
      'Play tokens regenerate automatically over time and through free daily bonuses and world-clear refills. This release includes no mandatory in-app purchases or real-money wagering.',
    ],
  },
  {
    h: 'Disclaimer & liability',
    p: [
      'PANIC ROOM is provided "as is" and "as available" without warranties of any kind. To the maximum extent permitted by applicable law, the publisher is not liable for loss of local save data or indirect damages.',
    ],
  },
  {
    h: 'Updates & Contact',
    p: [
      `These Terms take effect on ${LEGAL_EFFECTIVE_DATE} and apply to the version installed on your device. Questions or support requests can be sent to ${SUPPORT_EMAIL}.`,
    ],
  },
];
