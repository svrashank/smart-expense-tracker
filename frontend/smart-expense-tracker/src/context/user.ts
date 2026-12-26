import { createContext, useContext } from "react";
import type { User } from "../api/types";

// The signed-in user, loaded once by DashboardLayout. Null until it arrives.
export const UserContext = createContext<User | null>(null);

export const useUser = () => useContext(UserContext);

export const displayName = (user: User | null) => user?.name || user?.fullname || user?.email.split("@")[0] || "";
