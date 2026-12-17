import { IconProps } from ".";

export function SpeakerOffIcon(props: IconProps) {
  return (
    <svg
      xmlns="http://www.w3.org/2000/svg"
      width={24}
      height={24}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      <path d="M3.5 9.5v5H7l5 4v-13l-5 4H3.5z" />
      <path d="M16 9.5l5 5M21 9.5l-5 5" />
    </svg>
  );
}
