import type { ReactNode } from "react";

// The app's line icons: 16x16 grid, drawn in the current text colour. They are
// decorative; put the accessible name on the button or text next to them.

export type Icon = (props: { className?: string }) => ReactNode;

function icon(shape: ReactNode): Icon {
  return function LineIcon({ className = "size-3.5" }) {
    return (
      <svg
        aria-hidden="true"
        viewBox="0 0 16 16"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinecap="round"
        strokeLinejoin="round"
        className={`shrink-0 ${className}`}
      >
        {shape}
      </svg>
    );
  };
}

export const FileIcon = icon(<path d="M9 1.5H4v13h8.5V5L9 1.5zM9 1.5V5h3.5" />);
export const FolderIcon = icon(<path d="M1.5 13V3h4.6l1.6 2h6.8v8z" />);
export const TextIcon = icon(<path d="M2 2.5h12v8.5H7L4 13.5V11H2z" />);
export const NoteIcon = icon(<path d="M2.5 2.5h11v7l-4 4h-7zM13.5 9.5h-4v4" />);
export const CodeIcon = icon(<path d="M5 4.5 1.5 8 5 11.5M11 4.5 14.5 8 11 11.5" />);
export const MarkdownIcon = icon(
  <path d="M1.5 11.5v-7l3 3.5 3-3.5v7M12 4.5v7M9.8 9.3l2.2 2.2 2.2-2.2" />,
);
export const PinIcon = icon(<path d="M5.5 1.5h5L10 6.5l2.5 3h-9l2.5-3zM8 9.5v5" />);
export const RadarIcon = icon(
  <>
    <circle cx="8" cy="8" r="6.5" />
    <circle cx="8" cy="8" r="2.5" />
    <path d="M8 8l4.5-4.5" />
  </>,
);
export const GlobeIcon = icon(
  <>
    <circle cx="8" cy="8" r="6.5" />
    <path d="M1.5 8h13M8 1.5c4 4 4 9 0 13M8 1.5c-4 4-4 9 0 13" />
  </>,
);
export const LockIcon = icon(<path d="M3 7h10v7H3zM5 7V4.5a3 3 0 0 1 6 0V7" />);
export const ImageIcon = icon(<path d="M1.5 2.5h13v11h-13zM1.5 11l4-4 3.5 3.5 2-2 3.5 3" />);
export const TrashIcon = icon(<path d="M2 4h12M6 4V2h4v2M3.5 4l.7 10h7.6l.7-10M6.5 7v4M9.5 7v4" />);
export const CloseIcon = icon(<path d="M4 4l8 8M12 4l-8 8" />);
export const CopyIcon = icon(<path d="M5.5 5.5h8v8h-8zM10.5 5.5v-3h-8v8h3" />);
export const CheckIcon = icon(<path d="M3 8.5l3.5 3.5L13 4.5" />);
export const WarningIcon = icon(<path d="M8 2l6.5 11.5h-13zM8 6.5v3.5M8 11.8v.1" />);
