import type { User } from "@/lib/api";

export type ScreenProps = { user: User; onLogOut: () => void };
