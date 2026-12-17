import { IconProps } from ".";

export function SpeakerIcon(props: IconProps) {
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
      <path d="M15.5 9a4.2 4.2 0 010 6M18.2 6.5a8 8 0 010 11" />
    </svg>
  );
}
