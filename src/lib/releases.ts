export interface Highlight {
  text: string;
  /** GitHub username of whoever suggested this one. */
  suggestedBy?: string;
}

export interface Release {
  version: string;
  /** Month and year, as shown. */
  date: string;
  title: string;
  /** Up to three short lines. The full notes live on GitHub. */
  highlights: Highlight[];
}

/** Newest first. The landing page shows the first few: when releasing, add an
 *  entry on top. */
export const RELEASES: Release[] = [
  {
    version: "1.6.0",
    date: "Dec 2026",
    title: "Drop anything",
    highlights: [
      { text: "Drop files anywhere in the chat, in any mode.", suggestedBy: "ankitsharma9823" },
      { text: "Send whole folders, and choose which hidden items to leave out." },
      { text: "Files sent together arrive as one group: download them all, or pick one by one." },
    ],
  },
  {
    version: "1.5.0",
    date: "Oct 2026",
    title: "Install it as an app",
    highlights: [
      { text: "Its own icon and window on your phone or desktop." },
      { text: "On Android, share photos and files into ZeroRelay from other apps." },
      { text: "Starts fast, even on a weak connection." },
    ],
  },
  {
    version: "1.4.0",
    date: "Oct 2026",
    title: "Your storage, under control",
    highlights: [
      { text: "See how much space ZeroRelay uses on your device, and clear it." },
      { text: "Messages still show when your device is full, and you're told they won't be kept." },
      { text: "Faster transfers between Chrome, Edge and Firefox." },
    ],
  },
];
