import type { ButtonHTMLAttributes } from "react";

type Props = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: "primary" | "secondary";
};

export default function Button({ variant = "primary", className, type = "button", ...props }: Props) {
  return <button {...props} type={type} className={[variant, className].filter(Boolean).join(" ")} />;
}
